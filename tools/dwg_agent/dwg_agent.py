# -*- coding: utf-8 -*-
"""
IPTK MES 도면변환 프로그램 (사무실 PC 에서 실행)  — v358

웹 화면 [도면변환] 에서 올린 DWG(금형 전체 1개 파일, 2D 도면)를 가져와
  1) 도곽(도면 테두리)마다 부품을 찾아 부품별 PDF  →  <제번>_도면PDF.zip
  2) 부품별 가공용 파일  →  <제번>_가공용3D.zip
       STEP/<부품>.step : 윗면 외곽선 + 관통 구멍을 두께만큼 올린 2.5D 솔리드 (단순 판재·블록용, 확인 필요)
       DXF/<부품>.dxf   : 윗면(가공 윤곽) 도형 1:1, 원점 기준
       확인목록.csv     : 부품마다 결과·두께·크기·구멍 수·주의사항
를 만들어 다시 올린다.  AI 를 쓰지 않는 규칙 기반 변환이다.

쓰는 오픈소스: LibreDWG(dwg2dxf, GPL) · ezdxf(MIT) · matplotlib · shapely · CadQuery/OpenCascade(Apache/LGPL)
설치는 setup_windows.bat 이 %LOCALAPPDATA%\\IPTK\\dwg_tools 에 자동으로 받는다. (v371: 임시 폴더는 윈도우가 정리해 파이썬이 깨졌음)

실행:  python dwg_agent.py            (계속 대기하며 변환)
       python dwg_agent.py --once     (대기 중인 요청 1건만 처리하고 끝)
       python dwg_agent.py --file 도면.dwg --job 26ILA054A --out 결과폴더   (서버 없이 파일만 변환 — 시험용)
"""
import argparse, configparser, csv, io, json, math, os, re, shutil, socket, subprocess, sys, tempfile, threading, time, traceback, zipfile
from datetime import datetime, timezone

VERSION = "474"
DEFAULT_BASE = "https://hcsmart.github.io/iptk_1/tools/dwg_agent"   # 자동 업데이트를 받아 올 곳 (config.ini 의 base 가 있으면 그것)
HERE = os.path.dirname(os.path.abspath(__file__))
PART_RE = re.compile(r"^[A-Z]\d{2}[A-Z]$")
PAPER = {"A0": (1189, 841), "A1": (841, 594), "A2": (594, 420), "A3": (420, 297), "A4": (297, 210)}


def log(*a):
    s = datetime.now().strftime("%H:%M:%S") + " " + " ".join(str(x) for x in a)
    print(s, flush=True)
    try:
        with open(os.path.join(work_dir(), "dwg_agent.log"), "a", encoding="utf-8") as f:
            f.write(s + "\n")
    except Exception:
        pass


def work_dir():
    d = os.environ.get("IPTK_DWG_HOME")
    if not d:   # 옛 run_agent.bat(환경변수 없음): 새 위치에 도구가 있으면 그곳, 없으면 예전 임시 폴더
        new = os.path.join(os.environ.get("LOCALAPPDATA") or tempfile.gettempdir(), "IPTK", "dwg_tools")
        d = new if os.path.isdir(os.path.join(new, "libredwg")) else os.path.join(tempfile.gettempdir(), "iptk_dwg")
    os.makedirs(d, exist_ok=True)
    return d


# ───────────────────────── 서버(Supabase) ─────────────────────────
class Server:
    def __init__(self, cfg):
        import requests
        self.rq = requests
        self.url = cfg["url"].rstrip("/")
        self.key = cfg["key"]
        self.user = cfg["user"]
        self.pw = cfg["password"]
        self.tok = None
        self.refresh = None
        self.exp = 0
        self.lock = threading.Lock()   # v364: 상태 알림(별도 스레드)과 변환이 로그인 갱신을 동시에 하지 않게

    def _h(self, extra=None):
        h = {"apikey": self.key, "Authorization": "Bearer " + (self.tok or self.key)}
        if extra:
            h.update(extra)
        return h

    def login(self):
        email = self.user
        if "@" not in email:   # 이름/아이디 → 이메일 (웹 로그인과 같은 방식)
            r = self.rq.post(self.url + "/rest/v1/rpc/login_email", headers=self._h({"Content-Type": "application/json"}),
                             json={"p_name": email}, timeout=30)
            r.raise_for_status()
            email = r.json()
            if not email:
                raise RuntimeError("등록되지 않은 사용자입니다: " + self.user)
        r = self.rq.post(self.url + "/auth/v1/token?grant_type=password", headers={"apikey": self.key, "Content-Type": "application/json"},
                         json={"email": email, "password": self.pw}, timeout=30)
        if r.status_code >= 400:
            raise RuntimeError("로그인 실패 — config.ini 의 아이디/비밀번호를 확인하세요 (" + r.text[:120] + ")")
        self._take(r.json())

    def _take(self, j):
        self.tok = j["access_token"]
        self.refresh = j.get("refresh_token")
        self.exp = time.time() + int(j.get("expires_in", 3600)) - 120

    def ensure(self):
        with self.lock:
            self._ensure()

    def _ensure(self):
        if self.tok and time.time() < self.exp:
            return
        if self.refresh:
            try:
                r = self.rq.post(self.url + "/auth/v1/token?grant_type=refresh_token", headers={"apikey": self.key, "Content-Type": "application/json"},
                                 json={"refresh_token": self.refresh}, timeout=30)
                if r.status_code < 400:
                    return self._take(r.json())
            except Exception:
                pass
        self.login()

    def get(self, path):
        self.ensure()
        r = self.rq.get(self.url + "/rest/v1/" + path, headers=self._h(), timeout=60)
        r.raise_for_status()
        return r.json()

    def patch(self, table, match, body, ret=False):
        self.ensure()
        q = "&".join("%s=eq.%s" % (k, v) for k, v in match.items())
        r = self.rq.patch(self.url + "/rest/v1/%s?%s" % (table, q), headers=self._h({"Content-Type": "application/json",
                          "Prefer": "return=representation" if ret else "return=minimal"}), json=body, timeout=60)
        r.raise_for_status()
        return r.json() if ret else None

    def upsert(self, table, rows, on):
        self.ensure()
        r = self.rq.post(self.url + "/rest/v1/%s?on_conflict=%s" % (table, on), headers=self._h({"Content-Type": "application/json",
                         "Prefer": "resolution=merge-duplicates,return=minimal"}), json=rows, timeout=60)
        r.raise_for_status()

    def download(self, bucket, path, dest):
        self.ensure()
        r = self.rq.get(self.url + "/storage/v1/object/authenticated/%s/%s" % (bucket, path), headers=self._h(), timeout=600)
        r.raise_for_status()
        with open(dest, "wb") as f:
            f.write(r.content)

    def upload(self, bucket, path, src, ctype):
        self.ensure()
        with open(src, "rb") as f:
            r = self.rq.post(self.url + "/storage/v1/object/%s/%s" % (bucket, path), headers=self._h({"Content-Type": ctype, "x-upsert": "true"}),
                             data=f.read(), timeout=600)
        if r.status_code >= 400:
            raise RuntimeError("결과 올리기 실패: " + r.text[:160])


# ───────────────────────── DWG → DXF ─────────────────────────
def find_dwg2dxf():
    cands = [os.environ.get("DWG2DXF", ""), os.path.join(work_dir(), "libredwg", "dwg2dxf.exe"),
             os.path.join(HERE, "libredwg", "dwg2dxf.exe"), shutil.which("dwg2dxf") or ""]
    for c in cands:
        if c and os.path.exists(c):
            return c
    raise RuntimeError("dwg2dxf(LibreDWG)를 찾지 못했습니다 — setup_windows.bat 을 다시 실행하세요.")


def find_dwgread():
    d = os.path.dirname(find_dwg2dxf())
    for n in ("dwgread.exe", "dwgread"):
        c = os.path.join(d, n)
        if os.path.exists(c):
            return c
    return shutil.which("dwgread")


def json_to_dxf(jpath, out):
    """LibreDWG 의 읽기 결과(JSON) → ezdxf 도면 → DXF.
    (LibreDWG 의 DXF 쓰기가 실패하는 도면도 읽기는 대부분 되므로, 읽은 내용으로 직접 다시 그린다)"""
    import ezdxf
    with open(jpath, encoding="utf-8", errors="replace") as f:
        O = json.load(f)["OBJECTS"]
    H = {o["handle"][-1]: o for o in O if isinstance(o.get("handle"), list) and o["handle"]}
    ref = lambda r: r[-1] if isinstance(r, list) and r else None
    deg = lambda a: math.degrees(a or 0.0)
    doc = ezdxf.new("R2010", setup=True)
    doc.units = 4
    # 한글 글꼴 (윈도우 맑은 고딕) — PDF 에 한글이 나오게
    for fp in (r"C:\Windows\Fonts\malgun.ttf", "/usr/share/fonts/truetype/fonts-japanese-gothic.ttf"):
        if os.path.exists(fp):
            try:
                doc.styles.get("Standard").dxf.font = os.path.basename(fp)
            except Exception:
                pass
            break
    for o in O:   # 선 종류
        if o.get("object") == "LTYPE":
            n = o.get("name") or ""
            if n and n.upper() not in ("BYLAYER", "BYBLOCK") and n not in doc.linetypes:
                dashed = any(k in n.upper() for k in ("HID", "DASH", "CENT", "PHAN", "DOT", "DIVIDE", "BORDER"))
                try:
                    doc.linetypes.add(n, pattern=[6.0, 4.0, -2.0] if dashed else [0.0], description=o.get("description") or "")
                except Exception:
                    pass
    for o in O:   # 레이어
        if o.get("object") == "LAYER":
            n = o.get("name") or "0"
            lt = H.get(ref(o.get("ltype")), {}).get("name") or "Continuous"
            if lt not in doc.linetypes:
                lt = "Continuous"
            c = o.get("color")
            c = abs(c) if isinstance(c, int) and 0 < abs(c) < 256 else 7
            try:
                if n in doc.layers:
                    L = doc.layers.get(n)
                    L.dxf.linetype, L.dxf.color = lt, c
                else:
                    doc.layers.add(n, color=c, linetype=lt)
            except Exception:
                pass
    msp = doc.modelspace()
    bh = {h: o for h, o in H.items() if o.get("object") == "BLOCK_HEADER"}
    bname, cont = {}, {}
    for h, o in bh.items():
        n = o.get("name") or ""
        if n.upper() == "*MODEL_SPACE":
            cont[h] = msp
            continue
        if n.upper().startswith("*PAPER_SPACE"):
            cont[h] = None
            continue
        nn = re.sub(r"[<>/\\\":;?*|=`]", "_", n)
        if nn.startswith("_"):
            nn = "ANON" + nn
        base, k = nn or "B", 1
        while nn in doc.blocks:
            k += 1
            nn = "%s_%d" % (base, k)
        bp = o.get("base_pt") or [0, 0, 0]
        cont[h] = doc.blocks.new(nn, base_point=(bp[0], bp[1]))
        bname[h] = nn

    # 블록마다 첫 항목 → next → … → 끝 항목 사슬을 따라 소속을 정한다 (R2000 도면의 ownerhandle 은 믿을 수 없는 경우가 있음)
    owner_of = {}
    for h, o in bh.items():
        f, l = ref(o.get("first_entity")), ref(o.get("last_entity"))
        k, seen = f, 0
        while k and k in H and seen < 200000:
            owner_of.setdefault(k, h)
            if k == l:
                break
            k = ref(H[k].get("next_entity"))
            seen += 1
        for r in o.get("entities") or []:   # R2004+ 는 항목 목록
            owner_of.setdefault(ref(r), h)

    def target(e, depth=0):
        hh = e["handle"][-1] if isinstance(e.get("handle"), list) else None
        if hh in owner_of:
            return cont.get(owner_of[hh])
        if e.get("entmode") == 2:
            return msp
        if e.get("entmode") == 1:
            return None
        ow = ref(e.get("ownerhandle"))
        if ow in cont:
            return cont[ow]
        o2 = H.get(ow)
        if o2 is not None and o2.get("entity") and depth < 4:   # ATTRIB → 블록참조가 놓인 곳
            return target(o2, depth + 1)
        return None

    def attribs(e):
        a = {"layer": H.get(ref(e.get("layer")), {}).get("name") or "0"}
        c = e.get("color")
        if isinstance(c, int) and c != 256:
            a["color"] = 0 if c == 0 else (abs(c) if abs(c) < 256 else 7)
        lf = e.get("ltype_flags")
        if lf == 3:
            n = H.get(ref(e.get("ltype")), {}).get("name")
            if n and n in doc.linetypes:
                a["linetype"] = n
        elif lf == 1:
            a["linetype"] = "BYBLOCK"
        elif lf == 2:
            a["linetype"] = "Continuous"
        ex = e.get("extrusion")
        if ex and len(ex) == 3 and ex[2] < 0:
            a["extrusion"] = tuple(ex)
        return a

    n_ok = 0
    for e in O:
        t = e.get("entity")
        if not t or t in ("BLOCK", "ENDBLK", "SEQEND", "ATTDEF", "POINT", "VIEWPORT"):
            continue
        L = target(e)
        if L is None:
            continue
        try:
            a = attribs(e)
            if t == "LINE":
                L.add_line(e["start"], e["end"], dxfattribs=a)
            elif t == "CIRCLE":
                L.add_circle(e["center"], e["radius"], dxfattribs=a)
            elif t == "ARC":
                L.add_arc(e["center"], e["radius"], deg(e.get("start_angle")), deg(e.get("end_angle")), dxfattribs=a)
            elif t == "LWPOLYLINE":
                pts = e.get("points") or []
                bl = e.get("bulges") or []
                L.add_lwpolyline([(p[0], p[1], 0, 0, bl[i] if i < len(bl) else 0) for i, p in enumerate(pts)], format="xyseb",
                                 close=bool((e.get("flag") or 0) & 512), dxfattribs=a)
            elif t in ("TEXT", "ATTRIB"):
                a.update({"height": e.get("height") or 2.5, "rotation": deg(e.get("rotation")), "width": e.get("width_factor") or 1.0,
                          "insert": tuple(e["ins_pt"][:2])})
                te = L.add_text(str(e.get("text_value") or ""), dxfattribs=a)
                ha, va = e.get("horiz_alignment") or 0, e.get("vert_alignment") or 0
                if (ha or va) and e.get("alignment_pt"):
                    te.dxf.halign, te.dxf.valign = ha, va
                    te.dxf.align_point = tuple(e["alignment_pt"][:2])
            elif t == "MTEXT":
                xd = e.get("x_axis_dir") or [1, 0, 0]
                a.update({"insert": tuple(e["ins_pt"][:2]), "char_height": e.get("text_height") or 2.5, "width": e.get("rect_width") or 0,
                          "attachment_point": e.get("attachment") or 1, "rotation": math.degrees(math.atan2(xd[1], xd[0]))})
                L.add_mtext(str(e.get("text") or ""), dxfattribs=a)
            elif t == "INSERT" or t == "MINSERT":
                bn = bname.get(ref(e.get("block_header")))
                if bn:
                    sc = e.get("scale") or [1, 1, 1]
                    a.update({"xscale": sc[0] or 1, "yscale": sc[1] or 1, "zscale": sc[2] or 1, "rotation": deg(e.get("rotation"))})
                    L.add_blockref(bn, e["ins_pt"], dxfattribs=a)
            elif t.startswith("DIMENSION"):   # 치수 = 미리 그려 둔 익명 블록
                bn = bname.get(ref(e.get("block")))
                if bn:
                    sc = e.get("ins_scale") or [1, 1, 1]
                    a.update({"xscale": sc[0] or 1, "yscale": sc[1] or 1, "rotation": deg(e.get("ins_rotation"))})
                    a.pop("extrusion", None)
                    L.add_blockref(bn, (0, 0), dxfattribs=a)
            elif t == "SOLID":
                L.add_solid([e["corner1"], e["corner2"], e["corner3"], e["corner4"]], dxfattribs=a)
            elif t == "ELLIPSE":
                L.add_ellipse(e["center"], major_axis=e["sm_axis"], ratio=e.get("axis_ratio") or 1, start_param=e.get("start_angle") or 0,
                              end_param=e.get("end_angle") or math.tau, dxfattribs=a)
            elif t == "SPLINE":
                if e.get("fit_pts"):
                    L.add_spline(fit_points=[p[:3] if len(p) >= 3 else (p[0], p[1], 0) for p in e["fit_pts"]], degree=e.get("degree") or 3, dxfattribs=a)
                elif e.get("ctrl_pts"):
                    cp = [(p[0], p[1], p[2] if len(p) > 2 else 0) for p in e["ctrl_pts"]]
                    sp = L.add_spline(dxfattribs=a)
                    sp.dxf.degree = e.get("degree") or 3
                    sp.control_points = cp
                    if e.get("knots"):
                        sp.knots = e["knots"]
            elif t == "HATCH" and e.get("is_solid_fill"):
                h = L.add_hatch(color=a.get("color", 7), dxfattribs={"layer": a["layer"]})
                for pth in e.get("paths") or []:
                    pp = pth.get("polyline_paths")
                    if pp:
                        h.paths.add_polyline_path([(q["point"][0], q["point"][1], q.get("bulge", 0) or 0) for q in pp], is_closed=True)
            else:
                continue
            n_ok += 1
        except Exception:
            continue
    log("JSON 로 다시 그림:", n_ok, "개")
    doc.saveas(out)
    return out


def find_oda():
    """무료 ODA File Converter 가 설치돼 있으면 그 경로 (LibreDWG 가 못 읽는 DWG 대비)"""
    import glob
    for pat in [os.environ.get("ODA_CONVERTER", ""), r"C:\Program Files\ODA\ODAFileConverter*\ODAFileConverter.exe",
                r"C:\Program Files (x86)\ODA\ODAFileConverter*\ODAFileConverter.exe"]:
        for c in sorted(glob.glob(pat)) if pat else []:
            if os.path.exists(c):
                return c
    return None


def dxf_ok(path):
    try:
        doc = load_doc(path)
        return sum(1 for _ in doc.modelspace()) > 0
    except Exception:
        return False


def to_dxf(src, tmp):
    """DWG → DXF. 1순위 LibreDWG(오픈소스), 읽지 못하면 ODA File Converter(무료, 설치된 경우)"""
    if src.lower().endswith(".dxf"):
        return src
    src = os.path.abspath(src)
    out = os.path.abspath(os.path.join(tmp, "in.dxf"))
    err = ""
    try:
        exe = os.path.abspath(find_dwg2dxf())   # LibreDWG 폴더에서 실행(DLL) — 경로는 모두 전체 경로로
        p = subprocess.run([exe, "-y", "-o", out, src], capture_output=True, text=True, timeout=900, cwd=os.path.dirname(exe))
        if os.path.exists(out) and os.path.getsize(out) > 100 and dxf_ok(out):
            return out
        err = (p.stderr or p.stdout or "")[-200:]
    except Exception as ex:
        err = str(ex)
    try:   # LibreDWG 의 DXF 쓰기가 실패하면: 읽기(JSON) 결과로 직접 다시 그린다
        rd = find_dwgread()
        if rd:
            js = os.path.abspath(os.path.join(tmp, "in.json"))
            subprocess.run([rd, "-O", "json", "-o", js, src], capture_output=True, timeout=1800, cwd=os.path.dirname(rd))
            if os.path.exists(js) and os.path.getsize(js) > 1000:
                o3 = json_to_dxf(js, os.path.abspath(os.path.join(tmp, "in_json.dxf")))
                if dxf_ok(o3):
                    return o3
    except Exception as ex:
        err += " / JSON: %s" % str(ex)[:120]
    oda = find_oda()
    if oda:
        log("LibreDWG 로 읽지 못해 ODA File Converter 로 다시 시도")
        di, do = os.path.join(tmp, "oda_in"), os.path.join(tmp, "oda_out")
        os.makedirs(di, exist_ok=True)
        os.makedirs(do, exist_ok=True)
        shutil.copy(src, os.path.join(di, "in.dwg"))
        subprocess.run([oda, di, do, "ACAD2018", "DXF", "0", "1", "*.DWG"], capture_output=True, timeout=900)
        o2 = os.path.join(do, "in.dxf")
        if os.path.exists(o2) and dxf_ok(o2):
            return o2
    raise RuntimeError("DWG 를 읽지 못했습니다. CAD 에서 DXF 로 저장해 올리거나, 무료 ODA File Converter 를 설치해 주세요. (" + err + ")")


def load_doc(path):
    import ezdxf
    from ezdxf import recover
    try:
        doc, auditor = recover.readfile(path)
    except Exception:
        doc = ezdxf.readfile(path)
    return doc


# ───────────────────────── 도곽 찾기 ─────────────────────────
class Box:
    __slots__ = ("x0", "y0", "x1", "y1")

    def __init__(self, x0, y0, x1, y1):
        self.x0, self.y0, self.x1, self.y1 = min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)

    w = property(lambda s: s.x1 - s.x0)
    h = property(lambda s: s.y1 - s.y0)
    area = property(lambda s: (s.x1 - s.x0) * (s.y1 - s.y0))

    def contains(self, b, tol=0.0):
        return b.x0 >= self.x0 - tol and b.y0 >= self.y0 - tol and b.x1 <= self.x1 + tol and b.y1 <= self.y1 + tol

    def __repr__(self):
        return "Box(%.1f,%.1f %.1fx%.1f)" % (self.x0, self.y0, self.w, self.h)


def ebox(e, cache):
    """엔티티 범위 (블록 참조는 펼친 범위)"""
    k = id(e)
    if k in cache:
        return cache[k]
    from ezdxf import bbox
    b = None
    try:
        ext = bbox.extents([e], fast=True)
        if ext.has_data:
            b = Box(ext.extmin.x, ext.extmin.y, ext.extmax.x, ext.extmax.y)
    except Exception:
        b = None
    cache[k] = b
    return b


def paper_of(w, h):
    """도곽 크기 → 가장 가까운 A 용지와 배율 (모형공간 도곽은 배율만큼 커져 있다)"""
    L, S = max(w, h), min(w, h)
    best = None
    for name, (pw, ph) in PAPER.items():
        s = L / pw
        err = abs(S / s - ph) / ph
        if best is None or err < best[2]:
            best = (name, s, err)
    return best


def is_frame(b):
    if b is None or b.w <= 0 or b.h <= 0:
        return False
    r = min(b.w, b.h) / max(b.w, b.h)
    return 0.68 <= r <= 0.73 and paper_of(b.w, b.h)[2] < 0.03   # A 계열 비율 (1:√2)


def find_frames(msp, cache):
    """도곽 후보: A 용지 비율의 닫힌 사각 폴리선 또는 블록 참조. 다른 도곽 안에 든 것(표제란 등)은 뺀다."""
    cands = []
    for e in msp:
        t = e.dxftype()
        if t not in ("INSERT", "LWPOLYLINE", "POLYLINE"):
            continue
        if t == "INSERT":
            bn = (e.dxf.get("name") or "").upper()
            if bn.startswith("*") or bn.startswith("ANON"):   # 치수·익명 블록은 도곽이 아님
                continue
        if t != "INSERT":
            try:
                closed = e.closed if t == "LWPOLYLINE" else e.is_closed
                n = len(e) if t == "LWPOLYLINE" else len(list(e.vertices))
            except Exception:
                continue
            if not closed or n not in (4, 5):
                continue
        b = ebox(e, cache)
        if is_frame(b):
            cands.append((b, e))
    cands.sort(key=lambda x: -x[0].area)
    out = []
    for b, e in cands:
        if any(o[0].contains(b, tol=max(o[0].w, o[0].h) * 0.002) for o in out):
            continue
        out.append((b, e))
    # 너무 작은 것(가장 큰 도곽의 1/40 미만)은 상세도 테두리 등으로 보고 제외
    if out:
        big = out[0][0].area
        out = [x for x in out if x[0].area >= big / 40.0]
    return out


# ───────────────────────── 취소도면 (v437) ─────────────────────────
def _segments(e):
    """엔티티의 직선 조각 [(x0,y0,x1,y1)] — LINE · 폴리선의 곧은 변"""
    t = e.dxftype()
    try:
        if t == "LINE":
            a, b = e.dxf.start, e.dxf.end
            return [(a.x, a.y, b.x, b.y)]
        if t == "LWPOLYLINE":
            pts = [(p[0], p[1], p[4]) for p in e.get_points("xyseb")]
            closed = e.closed
        elif t == "POLYLINE":
            pts = [(v.dxf.location.x, v.dxf.location.y, v.dxf.get("bulge", 0) or 0) for v in e.vertices]
            closed = e.is_closed
        else:
            return []
        n = len(pts)
        out = []
        for i in range(n if closed else n - 1):
            p, q = pts[i], pts[(i + 1) % n]
            if abs(p[2]) < 1e-9:   # 호(bulge)가 아닌 곧은 변만
                out.append((p[0], p[1], q[0], q[1]))
        return out
    except Exception:
        return []


def cancel_mark(msp, box, frame_ent, cache):
    """도곽을 가로지르는 대각선(／ ＼) 이나 X 표시가 있으면 취소도면이다 (사용자 지시, v437).
    대각선 = 도곽 가로·세로를 각각 45% 넘게 건너가는 곧은 선 한 줄 (도곽 밖으로 12% 까지 삐져나와도 인정).
    → "X" (양쪽 방향 다 있음) · "대각선" (한쪽만) · None (취소 표시 없음)"""
    mx, my = box.w * 0.12, box.h * 0.12
    up = down = False

    def look(segs):
        nonlocal up, down
        for x0, y0, x1, y1 in segs:
            dx, dy = x1 - x0, y1 - y0
            if abs(dx) < box.w * 0.45 or abs(dy) < box.h * 0.45:
                continue
            if not (box.x0 - mx <= min(x0, x1) and max(x0, x1) <= box.x1 + mx and box.y0 - my <= min(y0, y1) and max(y0, y1) <= box.y1 + my):
                continue
            if dx * dy > 0:
                up = True
            else:
                down = True

    for e in msp:
        if e is frame_ent:
            continue
        t = e.dxftype()
        if t in ("LINE", "LWPOLYLINE", "POLYLINE"):
            if t != "LINE":
                b = ebox(e, cache)
                if b is None or b.w < box.w * 0.45 or b.h < box.h * 0.45:
                    continue
            look(_segments(e))
        elif t == "INSERT":   # 취소 표시를 블록으로 넣은 도면 — 도곽 크기만 한 블록만 펼쳐 본다
            b = ebox(e, cache)
            if b is None or b.w < box.w * 0.45 or b.h < box.h * 0.45:
                continue
            if not (box.x0 - mx <= b.x0 and b.x1 <= box.x1 + mx and box.y0 - my <= b.y0 and b.y1 <= box.y1 + my):
                continue
            try:
                for v in e.virtual_entities():
                    look(_segments(v))
            except Exception:
                continue
        if up and down:
            break
    return "X" if (up and down) else ("대각선" if (up or down) else None)


# 표제란 칸 이름 — CORE 는 표제란에만 있는 이름, 나머지는 개정표 등에도 있을 수 있는 이름
TITLE_CORE = re.compile(r"TITLE|MAT'?L|MATERIAL|SCALE|SIZE|(PART|DWG|DRAWING|DRW|MOLD|DIE|TOOL|JOB)[ .]*(NO|NAME|NUMBER)|품\s*명|품\s*번|도\s*명|도\s*번|재\s*질|척\s*도|금형\s*번호|규\s*격")
TITLE_SUB = re.compile(r"^(DATE|DRAWN|DRAW|DESIGN(ED)?|DESIGNER|CHECK(ED)?|APPROVED?|APP'?D|CHK'?D|DWN|Q'?TY|QUANTITY|UNIT|REV(ISION)?|HEAT.*|HARDNESS|HRC|MODEL|CUSTOMER|REMARKS?|SHEET|PROJECT(ION)?|NAME|설\s*계|제\s*도|검\s*도|승\s*인|수\s*량|날\s*짜|일\s*자|단\s*위|열\s*처\s*리|투\s*상.*|비\s*고)\b", re.I)


def title_cancel_mark(msp, box, frame_ent, cache, texts):
    """표제란 위에 그은 사선·X 표시 (사용자 지시, v439) — 도곽 전체를 가로지르지 않아도 취소도면이다.
    기울어진 곧은 선 한 줄이 지나가는 범위 안에 표제란 칸 이름이 3개 이상(표제란에만 있는 이름 1개 이상) 있으면 표제란을 그은 것으로 본다.
    투상법 기호·빈 칸 사선·부품 형상의 사선은 칸 이름을 덮지 않으므로 걸리지 않는다.
    → "표제란 X" · "표제란 사선" · None"""
    labs = []
    for t, x, y in texts:
        u = t.strip().upper()
        if len(u) > 30:   # 긴 주석 문장은 칸 이름이 아니다
            continue
        core = bool(TITLE_CORE.search(u))
        if core or TITLE_SUB.match(u):
            labs.append((x, y, core))
    if len(labs) < 3:
        return None
    mw, mh = box.w * 0.06, box.h * 0.025   # 이보다 작은 선은 기호·칸 하나짜리 사선
    tol = max(box.w, box.h) * 0.004
    up = down = False

    def covers(x0, y0, x1, y1):
        hit = [c for x, y, c in labs if x0 - tol <= x <= x1 + tol and y0 - tol <= y <= y1 + tol]
        return len(hit) >= 3 and any(hit)

    def look(segs):
        nonlocal up, down
        for x0, y0, x1, y1 in segs:
            dx, dy = x1 - x0, y1 - y0
            if abs(dx) < mw or abs(dy) < mh:
                continue
            a, b, c, d = min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)
            if a < box.x0 - box.w * 0.12 or c > box.x1 + box.w * 0.12 or b < box.y0 - box.h * 0.12 or d > box.y1 + box.h * 0.12:
                continue
            if covers(a, b, c, d):
                if dx * dy > 0:
                    up = True
                else:
                    down = True

    for e in msp:
        if e is frame_ent:
            continue
        t = e.dxftype()
        if t == "LINE":
            look(_segments(e))
        elif t in ("LWPOLYLINE", "POLYLINE", "INSERT"):
            b = ebox(e, cache)
            if b is None or b.w < mw or b.h < mh or not covers(b.x0, b.y0, b.x1, b.y1):
                continue
            if t != "INSERT":
                look(_segments(e))
                continue
            try:
                for v in e.virtual_entities():
                    look(_segments(v))
            except Exception:
                continue
        if up and down:
            break
    return "표제란 X" if (up and down) else ("표제란 사선" if (up or down) else None)


def texts_in(msp, box, cache):
    """도곽 안의 글자 (블록 속성·블록 안 글자 포함): (문자열, x, y)"""
    res = []

    def add(s, p):
        s = re.sub(r"\\[A-Za-z][^;]*;|[{}]", "", str(s or "")).strip()
        if s:
            res.append((s, p[0], p[1]))

    for e in msp:
        t = e.dxftype()
        try:
            if t in ("TEXT", "MTEXT"):
                p = e.dxf.insert
                if box.x0 <= p.x <= box.x1 and box.y0 <= p.y <= box.y1:
                    add(e.plain_text() if t == "MTEXT" else e.dxf.text, (p.x, p.y))
            elif t == "INSERT":
                b = ebox(e, cache)
                if b is None or not (box.x0 - 1 <= b.x0 and b.x1 <= box.x1 + 1 and box.y0 - 1 <= b.y0 and b.y1 <= box.y1 + 1):
                    continue
                for a in e.attribs:
                    add(a.dxf.text, (a.dxf.insert.x, a.dxf.insert.y))
                for v in e.virtual_entities():
                    if v.dxftype() in ("TEXT", "MTEXT"):
                        add(v.plain_text() if v.dxftype() == "MTEXT" else v.dxf.text, (v.dxf.insert.x, v.dxf.insert.y))
        except Exception:
            continue
    return res


def part_of_frame(texts, box, parts):
    """도곽 안 글자 중 금형번호 — PartList 목록에 있는 번호 우선, 표제란(오른쪽 아래)에 가까운 것"""
    hits = []
    for s, x, y in texts:
        for tok in re.split(r"[\s,/()\[\]]+", s.upper()):
            if PART_RE.match(tok):
                known = tok in parts
                d = math.hypot(box.x1 - x, y - box.y0) / max(box.w, box.h)
                hits.append((0 if known else 1, d, tok))
    if not hits:
        return None
    hits.sort()
    return hits[0][2]


# ───────────────────────── PDF ─────────────────────────
def render_pdf(doc, layout, box, filt, dest, paper_name):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from ezdxf.addons.drawing import RenderContext, Frontend
    from ezdxf.addons.drawing.matplotlib import MatplotlibBackend
    from ezdxf.addons.drawing.config import Configuration, ColorPolicy, BackgroundPolicy
    pw, ph = PAPER.get(paper_name, (box.w, box.h))
    if box.h > box.w:
        pw, ph = ph, pw
    fig = plt.figure(figsize=(pw / 25.4, ph / 25.4))
    ax = fig.add_axes([0, 0, 1, 1])
    cfg = Configuration(color_policy=ColorPolicy.BLACK, background_policy=BackgroundPolicy.WHITE, lineweight_scaling=0.6)
    ctx = RenderContext(doc)
    out = MatplotlibBackend(ax)
    Frontend(ctx, out, config=cfg).draw_layout(layout, finalize=True, filter_func=filt)
    m = max(box.w, box.h) * 0.004
    ax.set_xlim(box.x0 - m, box.x1 + m)
    ax.set_ylim(box.y0 - m, box.y1 + m)
    ax.set_aspect("equal", adjustable="box")
    ax.axis("off")
    fig.savefig(dest, format="pdf", facecolor="white")
    plt.close(fig)


# ───────────────────────── 제품형상 (v441) ─────────────────────────
def _alnum(s):
    return re.sub(r"[^A-Z0-9]", "", str(s or "").upper())


def is_layout_sheet(texts):
    """표제란에 LAY OUT(제품 그림 장) 이라고 적힌 도곽인가"""
    return any(re.sub(r"\s+", "", s.upper()) in ("LAYOUT", "LAY-OUT") for s, _, _ in texts)


def layout_score(texts, job, src_name):
    """여러 LAY OUT 장 가운데 이 도면(파일 이름·제번)의 것일수록 높은 점수"""
    stem = _alnum(os.path.splitext(os.path.basename(src_name or ""))[0])
    jb = _alnum(job)
    best = 0
    for s, _, _ in texts:
        for tok in re.split(r"[\s,/()\[\]]+", s.upper()):
            t = _alnum(tok)
            if len(t) < 5:
                continue
            if stem and (t == stem or (len(t) >= 6 and stem.startswith(t))):
                best = max(best, 3)
            elif jb and (t == jb or t.startswith(jb) or (len(t) >= 6 and jb.startswith(t))):
                best = max(best, 2)
    return best


def product_views(views, box):
    """LAY OUT 장의 뷰 묶음에서 제품(마지막 공정) 평면도와 그 옆·아래의 측면도를 고른다.
    평면도 = 도곽 폭의 25%·높이의 8% 를 넘는 묶음. 읽는 순서(위→아래, 왼쪽→오른쪽)로 마지막 것이 완성 제품이다."""
    plans = [v for v in views if v[0].w >= box.w * 0.25 and v[0].h >= box.h * 0.08]
    if not plans:
        return None
    low = min(v[0].y0 for v in plans)
    row = [v for v in plans if v[0].y0 - low < v[0].h * 0.5]
    plan = max(row, key=lambda v: v[0].x0)
    pb = plan[0]
    pick = [plan]
    for v in views:
        b = v[0]
        if v is plan or len(v[1]) < 3:
            continue
        ox = min(b.x1, pb.x1) - max(b.x0, pb.x0)
        oy = min(b.y1, pb.y1) - max(b.y0, pb.y0)
        below = b.h < pb.h * 0.35 and ox >= b.w * 0.7 and b.w >= pb.w * 0.5 and 0 <= pb.y0 - b.y1 < pb.h
        side = b.w < pb.w * 0.2 and oy >= b.h * 0.7 and b.h >= pb.h * 0.5 and 0 <= b.x0 - pb.x1 < pb.w * 0.5
        if below or side:
            pick.append(v)
    return pick


def render_shape(doc, layout, picks, dest, cache=None):
    """고른 뷰만 흰 바탕에 그려 PNG 로 (제작진행현황 「제품형상」 칸에 들어갈 그림) + 목록용 미리보기 dest.t.jpg"""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from ezdxf.addons.drawing import RenderContext, Frontend
    from ezdxf.addons.drawing.matplotlib import MatplotlibBackend
    from ezdxf.addons.drawing.config import Configuration, ColorPolicy, BackgroundPolicy
    ids = set()
    for _, ents in picks:
        ids.update(id(e) for e in ents)
    if cache is not None:   # 뷰 안에 든 구멍(원·블록) 등 실선 묶음에서 빠진 도형도 함께 그린다 (글자·치수는 제외)
        for e in layout:
            if id(e) in ids or e.dxftype() not in GEOM_TYPES | {"INSERT"}:
                continue
            b = ebox(e, cache)
            if b is not None and any(v[0].contains(b, tol=0.5) for v in picks):
                ids.add(id(e))
    x0 = min(v[0].x0 for v in picks); y0 = min(v[0].y0 for v in picks)
    x1 = max(v[0].x1 for v in picks); y1 = max(v[0].y1 for v in picks)
    w, h = max(x1 - x0, 1e-6), max(y1 - y0, 1e-6)
    m = max(w, h) * 0.04
    fw = 9.0
    fh = max(1.5, min(9.0, fw * (h + 2 * m) / (w + 2 * m)))
    fig = plt.figure(figsize=(fw, fh), dpi=120)
    ax = fig.add_axes([0, 0, 1, 1])
    cfg = Configuration(color_policy=ColorPolicy.BLACK, background_policy=BackgroundPolicy.WHITE, lineweight_scaling=1.6, min_lineweight=0.5)
    Frontend(RenderContext(doc), MatplotlibBackend(ax), config=cfg).draw_layout(layout, finalize=True, filter_func=lambda e: id(e) in ids)
    ax.set_xlim(x0 - m, x1 + m)
    ax.set_ylim(y0 - m, y1 + m)
    ax.set_aspect("equal", adjustable="box")
    ax.axis("off")
    fig.savefig(dest, format="png", facecolor="white")
    plt.close(fig)
    try:   # 목록용 작은 그림 (웹의 미리보기 규칙과 같은 이름: 원본 + .t.jpg)
        from PIL import Image
        im = Image.open(dest).convert("RGB")
        im.thumbnail((240, 240))
        im.save(dest + ".t.jpg", "JPEG", quality=85)
    except Exception:
        pass


# ───────────────────────── 윗면 찾기 · 2.5D ─────────────────────────
SKIP_TYPES = {"TEXT", "MTEXT", "DIMENSION", "HATCH", "LEADER", "MULTILEADER", "MLEADER", "ATTDEF", "ATTRIB", "POINT", "SOLID", "WIPEOUT", "IMAGE", "TOLERANCE", "VIEWPORT", "RAY", "XLINE"}
GEOM_TYPES = {"LINE", "ARC", "CIRCLE", "LWPOLYLINE", "POLYLINE", "ELLIPSE", "SPLINE"}


def solid_line(doc, e):
    """실선만 (숨은선·중심선·가상선 제외)"""
    try:
        lt = (e.dxf.get("linetype") or "BYLAYER").upper()
        if lt == "BYLAYER":
            lay = doc.layers.get(e.dxf.layer)
            lt = (lay.dxf.linetype if lay else "CONTINUOUS").upper()
        if lt == "BYBLOCK":
            lt = "CONTINUOUS"
        lay = (e.dxf.layer or "").upper()
        if any(k in lay for k in ("DIM", "치수", "HATCH", "CEN", "중심", "HID", "숨은", "TEXT", "문자", "TITLE", "BORDER", "도곽")):
            return False
        return lt in ("CONTINUOUS", "") or not any(k in lt for k in ("HID", "DASH", "CENT", "PHAN", "DOT", "DIVIDE", "BORDER"))
    except Exception:
        return True


def frame_geometry(doc, msp, box, frame_ent, cache):
    """도곽 안의 실선 도형 (도곽·표제란처럼 도곽 테두리에 붙은 것 제외)"""
    out = []
    tol = max(box.w, box.h) * 0.01
    for e in msp:
        if e is frame_ent:
            continue
        t = e.dxftype()
        if t not in GEOM_TYPES:
            continue
        b = ebox(e, cache)
        if b is None or not box.contains(b, tol=0.5):
            continue
        if not solid_line(doc, e):
            continue
        touch = (b.x0 - box.x0 < tol) or (box.x1 - b.x1 < tol) or (b.y0 - box.y0 < tol) or (box.y1 - b.y1 < tol)
        if touch:
            continue
        out.append((e, b))
    return out


def clusters(items, gap):
    """가까운 도형끼리 묶어 '뷰' 로 나눈다"""
    n = len(items)
    parent = list(range(n))

    def f(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    order = sorted(range(n), key=lambda i: items[i][1].x0)
    for a_i, a in enumerate(order):
        ba = items[a][1]
        for b in order[a_i + 1:]:
            bb = items[b][1]
            if bb.x0 > ba.x1 + gap:
                break
            if bb.y0 <= ba.y1 + gap and ba.y0 <= bb.y1 + gap:
                parent[f(a)] = f(b)
    g = {}
    for i in range(n):
        g.setdefault(f(i), []).append(items[i])
    res = []
    for mem in g.values():
        bx = Box(min(m[1].x0 for m in mem), min(m[1].y0 for m in mem), max(m[1].x1 for m in mem), max(m[1].y1 for m in mem))
        res.append((bx, [m[0] for m in mem]))
    res.sort(key=lambda x: -x[0].area)
    return res


def spec_dims(row):
    nums = []
    for k in ("spec",):
        s = str((row or {}).get(k) or "")
        nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", s)]
    t = (row or {}).get("thickness_dia")
    try:
        t = float(t) if t not in (None, "") else None
    except Exception:
        t = None
    return nums, t


def pick_top_view(views, nums, t):
    """윗면 = 크기가 규격의 두 큰 치수(가로·세로)와 맞는 뷰. 맞는 게 없으면 가장 큰 뷰"""
    if not views:
        return None, None, "뷰 없음"
    dims = sorted([x for x in nums if x > 0], reverse=True)
    if t is None and len(dims) >= 3:
        t = dims[2]
    if len(dims) >= 2:
        # 원형 부품(펀치·핀): 원만 있는 뷰의 지름이 규격 치수 하나와 맞으면 그 뷰가 윗면, 나머지 큰 치수가 길이
        for bx, ents in views:
            if ents and all(e.dxftype() == "CIRCLE" for e in ents) and abs(bx.w - bx.h) / max(bx.w, bx.h) < 0.01:
                D = bx.w
                rest = [x for x in dims if abs(x - D) / D >= 0.01]
                if len(rest) < len(dims) and rest:
                    return (bx, ents), rest[0], ""
        L, W = dims[0], dims[1]
        best = None
        for bx, ents in views:
            a, b = sorted([bx.w, bx.h], reverse=True)
            err = abs(a - L) / L + abs(b - W) / W
            if best is None or err < best[0]:
                best = (err, bx, ents)
        if best and best[0] < 0.06:
            return best[1:], t, ""
        return (views[0][0], views[0][1]), t, "규격(%s)과 맞는 뷰가 없어 가장 큰 뷰를 윗면으로 씀" % "×".join("%g" % d for d in dims[:3])
    return (views[0][0], views[0][1]), t, "규격 치수가 없어 가장 큰 뷰를 윗면으로 씀"


def view_polygon(ents):
    """윗면 도형 → (바깥 외곽 고리, 구멍 고리 목록, 원 목록, 메모).
    바깥 외곽 = 모든 닫힌 면을 합친 테두리. 구멍 = 바깥 외곽선에 닿지 않는 닫힌 선 덩어리(그 바깥 테두리).
    구멍 안의 구멍(카운터보어 안쪽 원 등)은 뺀다. 원은 원 그대로 기억해 STEP 에서 진짜 원으로 만든다"""
    from ezdxf import path as zpath
    from shapely.geometry import LineString, Point, Polygon
    from shapely.ops import polygonize, unary_union
    geoms, circles, plines = [], [], []
    for e in ents:
        if e.dxftype() == "LWPOLYLINE" and e.closed and len(e) >= 2:
            try:
                fl = [(v.x, v.y) for v in zpath.make_path(e).flattening(0.005)]
                plines.append(([(float(x), float(y), float(b)) for x, y, b in e.get_points("xyb")], fl))
            except Exception:
                pass
        if e.dxftype() == "CIRCLE":
            c = e.dxf.center
            circles.append((c.x, c.y, e.dxf.radius))
            geoms.append(Point(c.x, c.y).buffer(e.dxf.radius, quad_segs=64).exterior)
            continue
        try:
            pts = [(v.x, v.y) for v in zpath.make_path(e).flattening(0.005)]
            if len(pts) >= 2:
                geoms.append(LineString(pts))
        except Exception:
            continue
    if not geoms:
        return None, [], circles, "윤곽선 없음", []
    faces = list(polygonize(unary_union(geoms)))
    if not faces:
        return None, [], circles, "닫힌 외곽선을 찾지 못함", []
    shape = unary_union(faces)
    if shape.geom_type == "MultiPolygon":
        shape = max(shape.geoms, key=lambda g: g.area)
    outer = Polygon(shape.exterior)
    # 서로 닿는 선끼리 묶기
    n = len(geoms)
    par = list(range(n))

    def f(i):
        while par[i] != i:
            par[i] = par[par[i]]
            i = par[i]
        return i

    for i in range(n):
        for j in range(i + 1, n):
            if geoms[i].distance(geoms[j]) < 1e-3:
                par[f(i)] = f(j)
    comp = {}
    for i in range(n):
        comp.setdefault(f(i), []).append(geoms[i])
    tol = 1e-3
    holes = []
    for gs in comp.values():
        u = unary_union(gs)
        if u.distance(outer.exterior) < tol or not outer.contains(u):
            continue
        fs = list(polygonize(u))
        if not fs:
            continue
        hp = unary_union(fs)
        if hp.geom_type == "MultiPolygon":
            hp = max(hp.geoms, key=lambda g: g.area)
        holes.append(Polygon(hp.exterior))
    holes.sort(key=lambda h: -h.area)
    keep = []
    for h in holes:
        if not any(k.contains(h) for k in keep):
            keep.append(h)
    rings = [list(outer.exterior.coords)[:-1]] + [list(h.exterior.coords)[:-1] for h in keep]
    exact = [match_pline(r, plines) for r in rings]   # 닫힌 폴리선과 같은 고리면 원래 꼭짓점·호(bulge) 그대로
    return rings[0], rings[1:], circles, "", exact


def bulge_mid(p, q, b):
    """bulge 호의 가운데 점 (b>0 = 반시계)"""
    dx, dy = q[0] - p[0], q[1] - p[1]
    c = math.hypot(dx, dy)
    h = b * c / 2.0
    return ((p[0] + q[0]) / 2 + dy / c * h, (p[1] + q[1]) / 2 - dx / c * h)


def match_pline(ring, plines):
    """고리(ring)와 같은 모양의 닫힌 폴리선이 있으면 그 꼭짓점·bulge 목록"""
    from shapely.geometry import Polygon
    try:
        rp = Polygon(ring)
        if not rp.is_valid or rp.area <= 0:
            return None
    except Exception:
        return None
    for pl, fl in plines:
        try:
            pp = Polygon(fl)
            if pp.is_valid and pp.symmetric_difference(rp).area / rp.area < 0.005:
                return pl
        except Exception:
            continue
    return None


def pline_wp(pl, z=0):
    import cadquery as cq
    wp = cq.Workplane("XY").moveTo(pl[0][0], pl[0][1])
    n = len(pl)
    for i in range(n):
        x, y, b = pl[i]
        q = pl[(i + 1) % n]
        if abs(b) > 1e-9:
            wp = wp.threePointArc(bulge_mid((x, y), (q[0], q[1]), b), (q[0], q[1]))
        elif i < n - 1:
            wp = wp.lineTo(q[0], q[1])
    return wp.close()


def as_circle(pts, circles):
    """고리가 원이면 (cx, cy, r) — 도면의 원과 맞으면 그 원의 정확한 값"""
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    rs = [math.hypot(p[0] - cx, p[1] - cy) for p in pts]
    r = sum(rs) / len(rs)
    if r <= 0 or (max(rs) - min(rs)) / r > 0.02 or len(pts) < 16:
        return None
    c = min(circles, key=lambda c: abs(c[0] - cx) + abs(c[1] - cy) + abs(c[2] - r), default=None)
    if c and abs(c[2] - r) / r < 0.02 and math.hypot(c[0] - cx, c[1] - cy) < r * 0.02:
        return c
    return (cx, cy, r)


# ───────────────────────── 구멍표 (A : M8 THRU · B : Ø7 THRU Ø12 DP15 (UP) …) ─────────────────────────
TAP_PITCH = {2: .4, 2.5: .45, 3: .5, 4: .7, 5: .8, 6: 1, 8: 1.25, 10: 1.5, 12: 1.75, 14: 2, 16: 2, 18: 2.5, 20: 2.5, 24: 3}


def norm_txt(s):
    u = str(s or "").upper()
    for a in ("%%C", "Φ", "∅", "⌀", "ø"):
        u = u.replace(a.upper(), "Ø")
    return re.sub(r"\s+", " ", u).strip()


def parse_hole(spec):
    """'Ø7 THRU Ø12 DP15 (UP)' → {d, depth(None=관통), cb_d, cb_depth, side, tap, text}"""
    u = norm_txt(spec)
    side = "LO" if re.search(r"\(\s*LO\s*\)", u) else "UP"
    segs = []
    for m in re.finditer(r"(M|Ø)\s*(\d+(?:\.\d+)?)", u):
        segs.append((m.group(1), float(m.group(2)), m.end()))
    if not segs:
        return None
    out = []
    for k, (kind, d, end) in enumerate(segs):
        nxt = segs[k + 1][2] - len(str(segs[k + 1][1])) - 2 if k + 1 < len(segs) else len(u)
        tail = u[end:max(end, nxt)]
        dp = re.search(r"DP\s*(\d+(?:\.\d+)?)", tail)
        out.append({"kind": kind, "d": d, "thru": "THRU" in tail, "dp": float(dp.group(1)) if dp else None})
    a = out[0]
    tap = a["kind"] == "M"
    d = a["d"] - TAP_PITCH.get(a["d"], a["d"] * 0.15) if tap else a["d"]
    res = {"d": round(d, 3), "depth": None if (a["thru"] or a["dp"] is None) else a["dp"], "cb_d": None, "cb_depth": None,
           "side": side, "tap": a["d"] if tap else None, "text": spec}
    if len(out) > 1 and out[1]["kind"] == "Ø" and out[1]["d"] > d and out[1]["dp"]:
        res["cb_d"], res["cb_depth"] = out[1]["d"], out[1]["dp"]
    return res


def hole_table(texts):
    """도곽 안 글자에서 구멍표: {'A': spec, ...}"""
    tab = {}
    for s, x, y in texts:
        m = re.match(r"^\s*([A-Z])\s*:\s*(.*(?:Ø|M\d|%%C|Φ).*)$", norm_txt(s))
        if m:
            p = parse_hole(m.group(2))
            if p:
                tab[m.group(1)] = p
    return tab


def label_holes(holes, circles, texts, tab):
    """구멍마다 가장 가까운 표시글자(B1, A2 …)로 구멍표 내용을 붙인다 → [spec 또는 None]"""
    labs = []
    for s, x, y in texts:
        m = re.match(r"^\s*([A-Z])\s*(\d{1,2})\s*$", norm_txt(s))
        if m and m.group(1) in tab:
            labs.append((m.group(1), x, y))
    res = []
    for h in holes:
        c = as_circle(h, circles)
        if not c or not labs:
            res.append(None)
            continue
        cx, cy, r = c
        best = min(labs, key=lambda L: math.hypot(L[1] - cx, L[2] - cy))
        dist = math.hypot(best[1] - cx, best[2] - cy)
        sp = tab[best[0]]
        big = max(sp["cb_d"] or 0, sp["tap"] or 0, sp["d"])
        if dist <= max(4 * r, 15) and (abs(2 * r - big) / big < 0.2 or abs(2 * r - sp["d"]) / sp["d"] < 0.2):
            res.append(dict(sp, label=best[0], cx=cx, cy=cy))
        else:
            res.append(None)
    return res


def make_step(outer, holes, circles, t, dest, exact=None, specs=None):
    """2.5D 솔리드: 외곽을 두께만큼 올리고 구멍을 관통. 원은 진짜 원, 닫힌 폴리선은 원래 선·호 그대로(곡면)"""
    import cadquery as cq
    exact = exact or [None] * (1 + len(holes))

    def body(ring, ex):
        c = as_circle(ring, circles)
        if c:
            return cq.Workplane("XY").center(c[0], c[1]).circle(c[2]).extrude(t)
        if ex:
            try:
                return pline_wp(ex).extrude(t)
            except Exception:
                pass
        return cq.Workplane("XY").polyline(simplify(ring)).close().extrude(t)

    def cyl(cx, cy, d, z0, h):
        return cq.Workplane("XY").workplane(offset=z0).center(cx, cy).circle(d / 2.0).extrude(h)

    def from_side(side, depth):
        depth = min(depth, t)
        return (t - depth, depth) if side == "UP" else (0.0, depth)

    specs = specs or [None] * len(holes)
    wp = body(outer, exact[0])
    for h, ex, sp in zip(holes, exact[1:], specs):
        if sp:   # 구멍표대로: 본 구멍(관통 또는 깊이) + 카운터보어(깊이·방향)
            cx, cy = sp["cx"], sp["cy"]
            z0, hh = (0.0, t) if sp["depth"] is None else from_side(sp["side"], sp["depth"])
            wp = wp.cut(cyl(cx, cy, sp["d"], z0, hh))
            if sp["cb_d"]:
                z0, hh = from_side(sp["side"], sp["cb_depth"])
                wp = wp.cut(cyl(cx, cy, sp["cb_d"], z0, hh))
            continue
        wp = wp.cut(body(h, ex))
    cq.exporters.export(wp, dest)
    return len(holes)


def insert_circles(doc, msp, tb, cache):
    """v474: 윗면 뷰 안의 블록(INSERT)으로 그린 구멍 기호에서 원을 꺼낸다 → [(cx, cy, r)] — 입체보기 형상 전용 (STEP 은 건드리지 않음)"""
    out = []

    def walk(e, depth):
        try:
            for v in e.virtual_entities():
                t = v.dxftype()
                if t == "CIRCLE" and solid_line(doc, v):
                    c = v.dxf.center
                    out.append((float(c.x), float(c.y), float(v.dxf.radius)))
                elif t == "INSERT" and depth < 2:
                    walk(v, depth + 1)
        except Exception:
            pass

    for e in msp:
        if e.dxftype() != "INSERT":
            continue
        b = ebox(e, cache)
        if b is None or not tb.contains(b, tol=0.5):
            continue
        walk(e, 0)
    return out


def shape_json(outer, holes, circles, tb, t, extra=None):
    """v474: 웹 「입체보기」용 형상 자료 — 윗면 외곽과 구멍을 왼쪽 아래 원점으로 옮겨 작게 담는다.
    {v, w, h, t, o:[[x,y]…] 또는 oc:[cx,cy,r], p:[[[x,y]…]…], c:[[cx,cy,r]…]}  (w·h = 윗면 가로·세로, p = 다각형 구멍, c = 원 구멍)  (원은 원으로, 나머지는 꺾은선)
    기존 결과(PDF·STEP·DXF)와 상관없는 덧붙임이라, 실패하면 None 을 돌려주고 변환은 그대로 계속한다"""
    from shapely.geometry import Polygon
    x0, y0 = tb.x0, tb.y0
    big = max(tb.w, tb.h) or 1.0

    def ring(pts, tol):
        try:
            g = Polygon(pts).simplify(tol, preserve_topology=True)
            pts = list(g.exterior.coords)[:-1] if g.geom_type == "Polygon" and not g.is_empty else pts
        except Exception:
            pass
        return [[round(x - x0, 2), round(y - y0, 2)] for x, y in pts]

    def circ(c):
        return [round(c[0] - x0, 2), round(c[1] - y0, 2), round(c[2], 3)]

    for tol in (big / 4000.0, big / 1500.0, big / 600.0, big / 250.0):   # 너무 크면 더 성기게
        d = {"v": 1, "w": round(tb.w, 2), "h": round(tb.h, 2), "t": round(float(t), 2) if t and t > 0 else 0, "p": [], "c": []}
        oc = as_circle(outer, circles)
        if oc:
            d["oc"] = circ(oc)
        else:
            d["o"] = ring(outer, tol)
            if len(d["o"]) < 3:
                return None
        for hr in holes[:400]:
            c = as_circle(hr, circles)
            if c:
                d["c"].append(circ(c))
            else:
                r = ring(hr, tol)
                if len(r) >= 3:
                    d["p"].append(r)
        if extra and not oc:   # 블록으로 그린 구멍: 외곽 안에 온전히 들어오고, 이미 있는 구멍과 겹치지 않는 것만 (동심원은 큰 것 하나)
            from shapely.geometry import Point
            body = Polygon(outer)
            have = [Point(c[0] + x0, c[1] + y0).buffer(c[2]) for c in d["c"]] + [Polygon([(x + x0, y + y0) for x, y in r]) for r in d["p"]]
            for c in sorted(extra, key=lambda c: -c[2]):
                if len(d["c"]) >= 600 or c[2] <= 0 or c[2] * 2 > min(tb.w, tb.h) * 0.6:
                    continue
                g = Point(c[0], c[1]).buffer(c[2])
                if not body.contains(g) or any(g.intersects(h) for h in have):
                    continue
                have.append(g)
                d["c"].append(circ(c))
        if len(json.dumps(d, separators=(",", ":"))) <= 120000:
            return d
    return None


def simplify(ring, tol=0.002):
    from shapely.geometry import Polygon
    try:
        p = Polygon(ring).simplify(tol, preserve_topology=True)
        return list(p.exterior.coords)[:-1]
    except Exception:
        return ring


def nested_circles(circles):
    """같은 중심에 원이 2개 이상 → 카운터보어·단차 구멍일 수 있음"""
    seen = {}
    for x, y, r in circles:
        k = (round(x, 2), round(y, 2))
        seen[k] = seen.get(k, 0) + 1
    return sum(1 for v in seen.values() if v > 1)


def write_dxf(doc, ents, box, dest):
    import ezdxf
    from ezdxf.addons import Importer
    from ezdxf.math import Matrix44
    nd = ezdxf.new("R2010", setup=True)
    nd.units = doc.units if doc.units else 4
    imp = Importer(doc, nd)
    imp.import_entities(ents, nd.modelspace())
    imp.finalize()
    m = Matrix44.translate(-box.x0, -box.y0, 0)
    for e in nd.modelspace():
        try:
            e.transform(m)
        except Exception:
            pass
    nd.saveas(dest)


# ───────────────────────── 변환 전체 ─────────────────────────
def undup(s):
    """'BUTTON, DIE BUTTON, DIE' 처럼 같은 말이 두 번 붙은 품명 → 'BUTTON, DIE'"""
    s = re.sub(r"\s+", " ", str(s or "")).strip()
    n = len(s)
    if n > 2 and n % 2 == 1 and s[n // 2] == " " and s[:n // 2] == s[n // 2 + 1:]:
        return s[:n // 2]
    return s


def ungzip_if(path, tmp):
    """gzip 으로 압축된 파일이면 풀어서 그 경로 (확장자는 원래 파일 이름 기준: .dxf)"""
    import gzip
    with open(path, "rb") as f:
        head = f.read(2)
    if head != b"\x1f\x8b":
        return path
    base = os.path.basename(path)
    base = base[:-3] if base.lower().endswith(".gz") else base
    if not base.lower().endswith((".dxf", ".dwg")):
        base += ".dxf"
    out = os.path.join(tmp, "unz_" + base)
    with gzip.open(path, "rb") as fi, open(out, "wb") as fo:
        shutil.copyfileobj(fi, fo)
    return out


def safe(s):
    return re.sub(r"[^\w\-가-힣.]+", "_", str(s or "")).strip("_")[:60]


def convert(src, job, parts_rows, out_dir, progress=None, src_name=None):
    """src(DWG/DXF) → out_dir 에 PDF zip · 가공용 zip. 결과 요약 dict
    v370: progress(pct, text) 를 주면 단계마다 진행률(0~100)을 알린다"""
    prog = progress or (lambda pct, text: None)
    tmp = tempfile.mkdtemp(prefix="cv_", dir=work_dir())
    try:
        prog(6, "도면 파일 여는 중")
        src = ungzip_if(src, tmp)   # v361: 웹이 압축(gzip)해 올린 DXF 는 풀어서
        dxf = to_dxf(src, tmp)
        doc = load_doc(dxf)
        prog(12, "도곽(도면 테두리) 찾는 중")
        msp = doc.modelspace()
        cache = {}
        parts = {str(r.get("part_no") or "").upper(): r for r in parts_rows if r.get("part_no")}
        frames = find_frames(msp, cache)
        log("도곽", len(frames), "개")
        prog(18, "도곽 %d장 찾음" % len(frames))
        pdf_dir = os.path.join(tmp, "pdf")
        step_dir = os.path.join(tmp, "cad", "STEP")
        dxf_dir = os.path.join(tmp, "cad", "DXF")
        for d in (pdf_dir, step_dir, dxf_dir):
            os.makedirs(d, exist_ok=True)
        rows = []
        if not frames:
            ext = None
            from ezdxf import bbox
            e2 = bbox.extents(msp, fast=True)
            if e2.has_data:
                ext = Box(e2.extmin.x, e2.extmin.y, e2.extmax.x, e2.extmax.y)
            if ext is None:
                raise RuntimeError("도면에 그려진 것이 없습니다.")
            frames = [(ext, None)]
            log("도곽을 찾지 못해 도면 전체를 한 장으로 처리")
        used = {}
        shapes = {}   # v474: 부품번호 → 입체보기용 형상 자료
        cancelled = 0
        lay_sheets = []   # v441: 제품 그림(LAY OUT) 장 후보 — (점수, 취소 아님, 순서, 도곽, 도곽 엔티티)
        for i, (box, fe) in enumerate(frames, 1):
            prog(18 + int(67 * (i - 1) / max(1, len(frames))), "도곽 %d/%d 처리 중" % (i, len(frames)))   # v370: 18% → 85%
            sheet_texts = texts_in(msp, box, cache)
            pn = part_of_frame(sheet_texts, box, parts) if fe is not None else None
            # v437: 도곽에 대각선·X 표시가 있으면 취소도면 — PDF·STEP·DXF 를 만들지 않고 확인목록에만 남긴다
            # v439: 표제란 위에만 그은 사선·X 도 취소도면 (도곽을 못 찾아 한 장으로 처리할 때도 본다)
            cm = (cancel_mark(msp, box, fe, cache) if fe is not None else None) or title_cancel_mark(msp, box, fe, cache, sheet_texts)
            # v441: LAY OUT 장은 제품형상 그림 후보로 모아 둔다 — X 표시(취소)가 있어도 제품 그림만은 쓴다 (사용자 지시)
            if fe is not None and is_layout_sheet(sheet_texts):
                lay_sheets.append((layout_score(sheet_texts, job, src_name or src), 0 if cm else 1, i, box, fe))
            if cm:
                cancelled += 1
                crow = parts.get(pn or "", {})
                rows.append({"부품": pn or ("SHEET%02d" % i), "품명": undup(crow.get("part_name") or ""), "용지": paper_of(box.w, box.h)[0], "결과": "취소도면",
                             "두께": "", "윗면 가로": "", "윗면 세로": "", "구멍 수": "",
                             "주의": "%s 표시 — 취소도면으로 보고 PDF·STEP·DXF 를 만들지 않음" % {"X": "도곽에 X", "대각선": "도곽에 대각선(／)", "표제란 X": "표제란에 X", "표제란 사선": "표제란에 사선(／)"}[cm]})
                log(" ", pn or ("SHEET%02d" % i), "취소도면 (%s)" % cm)
                continue
            key = pn or ("SHEET%02d" % i)
            used[key] = used.get(key, 0) + 1
            name = key if used[key] == 1 else "%s_%d" % (key, used[key])
            row = parts.get(pn or "", {})
            pname = safe(undup(row.get("part_name") or ""))
            paper = paper_of(box.w, box.h)[0]
            note = []
            # PDF
            pdf_name = "%s%s_%s.pdf" % (name, ("_" + pname) if pname else "", paper)
            try:
                render_pdf(doc, msp, box, lambda e, b=box: (ebox(e, cache) is not None and b.contains(ebox(e, cache), tol=1.0)), os.path.join(pdf_dir, pdf_name), paper)
            except Exception as ex:
                note.append("PDF 실패: %s" % ex)
            # 윗면 · DXF · STEP
            st, th, ow, oh, nh = "확인 필요", "", "", "", ""
            if fe is not None or len(frames) == 1:
                geo = frame_geometry(doc, msp, box, fe, cache)
                views = clusters(geo, gap=max(box.w, box.h) * 0.012)
                nums, t = spec_dims(row)
                ftexts = sheet_texts
                if not nums:   # PartList 규격이 없으면 표제란 MAT'L SIZE (예: 30.00*80.00*132.00)
                    for s0, _, _ in ftexts:
                        if re.match(r"^\s*\d+(\.\d+)?\s*[*xX×]\s*\d+(\.\d+)?(\s*[*xX×]\s*\d+(\.\d+)?)?\s*$", s0):
                            nums = [float(v) for v in re.findall(r"\d+(?:\.\d+)?", s0)]
                            note.append("규격은 표제란 MAT'L SIZE(%s) 사용" % s0.strip())
                            break
                top, t, why = pick_top_view(views, nums, t)
                if why:
                    note.append(why)
                if top:
                    tb, tents = top
                    ow, oh = "%.2f" % tb.w, "%.2f" % tb.h
                    try:
                        write_dxf(doc, tents, tb, os.path.join(dxf_dir, name + ".dxf"))
                    except Exception as ex:
                        note.append("DXF 실패: %s" % ex)
                    outer, holes, circles, why2, exact = view_polygon(tents)
                    if why2:
                        note.append(why2)
                    shape = outer
                    if shape is not None and pn and pn not in shapes:   # v474: 입체보기용 형상 (실패해도 변환은 그대로)
                        try:
                            sj = shape_json(outer, holes, circles, tb, t, insert_circles(doc, msp, tb, cache))
                            if sj:
                                shapes[pn] = sj
                        except Exception as ex:
                            log("  형상 자료 실패(무시):", str(ex)[:80])
                    if shape is not None and t and t > 0:
                        try:
                            tab = hole_table(ftexts)
                            specs = label_holes(holes, circles, ftexts, tab) if tab else None
                            h = make_step(outer, holes, circles, t, os.path.join(step_dir, name + ".step"), exact, specs)
                            th, nh = "%g" % t, str(h)
                            if specs and any(specs):
                                cnt = {}
                                for sp in specs:
                                    if sp:
                                        cnt.setdefault(sp["label"], [sp, 0])[1] += 1
                                desc = []
                                for L in sorted(cnt):
                                    sp, n = cnt[L]
                                    d = ("M%g 탭(드릴 Ø%g)" % (sp["tap"], sp["d"])) if sp["tap"] else "Ø%g" % sp["d"]
                                    d += " 관통" if sp["depth"] is None else " 깊이%g" % sp["depth"]
                                    if sp["cb_d"]:
                                        d += " + Ø%g 깊이%g" % (sp["cb_d"], sp["cb_depth"])
                                    d += "(아래)" if sp["side"] == "LO" else ""
                                    desc.append("%s %s×%d" % (L, d, n))
                                note.append("구멍표 반영: " + ", ".join(desc))
                                if any(sp and sp["tap"] for sp in specs):
                                    note.append("탭은 드릴 구멍으로만 만듦 — 나사는 CAM 에서")
                            left = sum(1 for k, hh in enumerate(holes) if not (specs and specs[k]) and as_circle(hh, circles))
                            if nested_circles(circles) and left:
                                note.append("구멍표에 없는 동심원 구멍 — 카운터보어·단차는 관통구멍(큰 지름)으로 만들었으니 확인")
                            if not why:
                                st = "자동 (2.5D)"
                        except Exception as ex:
                            note.append("STEP 실패: %s" % str(ex)[:80])
                    elif shape is not None:
                        note.append("두께를 알 수 없어 STEP 은 만들지 않음 (PartList 규격·두께 확인)")
            if not pn:
                note.append("도곽에서 금형번호를 찾지 못함")
            rows.append({"부품": name, "품명": undup(row.get("part_name") or ""), "용지": paper, "결과": st, "두께": th, "윗면 가로": ow, "윗면 세로": oh,
                         "구멍 수": nh, "주의": " / ".join(note)})
            log(" ", name, paper, st, (" / ".join(note))[:120])
        # 확인목록
        with open(os.path.join(tmp, "cad", "확인목록.csv"), "w", encoding="utf-8-sig", newline="") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)
        with open(os.path.join(tmp, "cad", "읽어주세요.txt"), "w", encoding="utf-8") as f:
            f.write("IPTK MES 도면변환 결과 (%s)\n\n" % job +
                    "STEP: 2D 도면의 윗면 외곽선과 관통 구멍을 두께만큼 올린 2.5D 솔리드입니다.\n"
                    "      포켓 깊이·카운터보어·탭·경사면·라운드 등은 반영되지 않으니 가공 전에 반드시 도면과 대조하세요.\n"
                    "DXF : 윗면(가공 윤곽) 도형을 1:1, 왼쪽 아래 원점으로 옮긴 것입니다.\n"
                    "확인목록.csv: 부품마다 결과와 주의사항.\n"
                    "취소도면: 도곽이나 표제란에 사선(／)·X 표시가 있는 도면은 취소도면으로 보고 PDF·STEP·DXF 를 만들지 않습니다 (확인목록에 「취소도면」으로 표시).\n")
        # v441: 제품형상 — LAY OUT 장에서 완성 제품 그림만 뽑는다 (없으면 만들지 않음 → 제작계획등록에서 손으로 올림)
        os.makedirs(out_dir, exist_ok=True)
        shape_png, shape_note = None, "LAY OUT(제품 그림) 장이 없어 제품형상은 만들지 않음"
        for sc, ok, i, box, fe in sorted(lay_sheets, key=lambda x: (-x[0], -x[1], -x[2])):
            try:
                picks = product_views(clusters(frame_geometry(doc, msp, box, fe, cache), gap=max(box.w, box.h) * 0.012), box)
                if not picks:
                    shape_note = "LAY OUT 장에서 제품 그림을 찾지 못함"
                    continue
                shape_png = os.path.join(out_dir, "%s_제품형상.png" % safe(job))
                render_shape(doc, msp, picks, shape_png, cache)
                shape_note = "제품형상: LAY OUT 장(도곽 %d)%s" % (i, "" if ok else " — X 표시 장이지만 제품 그림만 사용")
                shutil.copyfile(shape_png, os.path.join(tmp, "cad", "제품형상.png"))
                break
            except Exception as ex:
                shape_png, shape_note = None, "제품형상 실패: %s" % str(ex)[:80]
        log(" ", shape_note)
        prog(86, "결과 압축 중")
        pz = os.path.join(out_dir, "%s_도면PDF.zip" % safe(job))
        cz = os.path.join(out_dir, "%s_가공용3D.zip" % safe(job))
        _zip(pdf_dir, pz)
        _zip(os.path.join(tmp, "cad"), cz)
        auto = sum(1 for r in rows if r["결과"].startswith("자동"))
        return {"sheets": len(rows), "step_auto": auto, "step_files": len(os.listdir(step_dir)), "dxf_files": len(os.listdir(dxf_dir)),
                "pdf_files": len(os.listdir(pdf_dir)), "cancelled": cancelled, "rows": rows, "pdf_zip": pz, "cad_zip": cz,
                "shape_png": shape_png, "shape_note": shape_note, "shapes": shapes}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def _zip(folder, dest):
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as z:
        for root, _, files in os.walk(folder):
            for fn in sorted(files):
                full = os.path.join(root, fn)
                z.write(full, os.path.relpath(full, folder))


# ───────────────────────── 대기 · 처리 ─────────────────────────
BUCKET = "mes-drawing"
TABLE = "dwg_convert_jobs"


def now():
    return datetime.now(timezone.utc).isoformat()


STATE = {"s": "idle"}


def heartbeat_loop(sv):
    """v364: 20초마다 '살아 있음' 알림 — 변환이 몇 분 걸려도 웹에 '변환 PC 연결됨' 이 계속 보이게 (전엔 변환 중엔 알림이 멈춰 2분 뒤 '꺼짐' 으로 보였음)"""
    while True:
        heartbeat(sv, STATE["s"])
        time.sleep(20)


def self_update(base):
    """v364: 사이트에 새 버전 dwg_agent.py 가 있으면 받아서 바꾸고 다시 시작 (run_agent.bat 이 10초 뒤 다시 켬)"""
    try:
        import requests
        r = requests.get(base.rstrip("/") + "/dwg_agent.py?t=%d" % time.time(), timeout=30)
        if r.status_code != 200:
            return
        m = re.search(r'^VERSION = "(\d+)"', r.text, re.M)
        if not m or int(m.group(1)) <= int(VERSION):
            return
        compile(r.text, "dwg_agent.py", "exec")   # 받은 파일이 깨져 있으면 바꾸지 않는다
        me = os.path.abspath(__file__)
        with open(me + ".new", "w", encoding="utf-8") as f:
            f.write(r.text)
        os.replace(me + ".new", me)
        log("새 버전 v%s 로 업데이트했습니다 — 곧 다시 시작합니다." % m.group(1))
        sys.exit(3)
    except SystemExit:
        raise
    except Exception as ex:
        log("업데이트 확인 실패(무시):", str(ex)[:120])


def heartbeat(sv, state):
    try:
        sv.upsert("page_state", [{"page": "cfg:dwg_agent", "data": {"last_seen": now(), "host": socket.gethostname(), "version": VERSION, "state": state}}], "page")
    except Exception as ex:
        log("상태 알림 실패:", ex)


def parts_of(sv, job):
    rows = []
    for t in ("partlist_materials", "partlist_purchases"):
        try:
            rows += sv.get("%s?select=part_no,part_name,spec,thickness_dia&job_no=eq.%s" % (t, job))
        except Exception:
            pass
    return rows


IMG_BUCKET = "mes-attach"


def put_shape(sv, job, png):
    """v441: 제품형상 그림을 올리고, 같은 관리제번(공정 A·B·C…)의 제작계획 가운데 제품형상이 비어 있는 줄에만 넣는다. → 넣은 줄 수"""
    m = re.match(r"^(.*\d)([A-Z])$", str(job or "").strip().upper())
    base = m.group(1) if m else str(job or "").strip().upper()
    from urllib.parse import quote
    rows = sv.get("sales_plans?select=job_no,image_url&job_no=like.%s*" % quote(base))
    todo = [r["job_no"] for r in rows if not (r.get("image_url") or "").strip()
            and (r["job_no"].upper() == base or re.match(r"^%s[A-Z]$" % re.escape(base), r["job_no"].upper()))]
    if not todo:
        return 0
    key = re.sub(r"[^A-Za-z0-9._-]", "_", base) or "common"
    path = "parts/%s/shape_dwg_%d.png" % (key, int(time.time() * 1000))
    sv.upload(IMG_BUCKET, path, png, "image/png")
    if os.path.exists(png + ".t.jpg"):
        try:
            sv.upload(IMG_BUCKET, path + ".t.jpg", png + ".t.jpg", "image/jpeg")
        except Exception:
            pass
    url = "%s/storage/v1/object/public/%s/%s" % (sv.url, IMG_BUCKET, path)
    n = 0
    for jn in todo:
        got = sv.patch("sales_plans", {"job_no": quote(jn)}, {"image_url": url}, ret=True)
        n += len(got or [])
    return n


def put_part_shapes(sv, job, shapes):
    """v474: 부품 형상 자료를 part_shapes 표에 넣는다 (같은 제번·부품은 덮어씀). → 넣은 수. 표가 없거나 실패하면 예외 → 부르는 쪽에서 무시"""
    rows = [{"job_no": job, "part_no": pn, "shape": sh, "updated_at": now()} for pn, sh in shapes.items()]
    for i in range(0, len(rows), 20):
        sv.upsert("part_shapes", rows[i:i + 20], "job_no,part_no")
    return len(rows)


def process_one(sv):
    rs = sv.get("%s?select=*&status=eq.waiting&order=created_at&limit=1" % TABLE)
    if not rs:
        return False
    j = rs[0]
    got = sv.patch(TABLE, {"id": j["id"], "status": "waiting"}, {"status": "working", "message": "변환 중 (%s)" % socket.gethostname(), "started_at": now()}, ret=True)
    if not got:
        return True   # 다른 PC 가 먼저 가져감
    log("변환 시작", j["id"], j.get("job_no"), j.get("src_name"))
    last = {"t": 0.0, "pct": -1}

    def progress(pct, text, force=False):
        """v370: 진행률(0~100)·단계를 웹에 알린다. 너무 잦지 않게 2초에 한 번 (단계가 크게 바뀌면 바로)"""
        pct = max(0, min(100, int(pct)))
        if not force and time.time() - last["t"] < 2 and pct - last["pct"] < 10:
            return
        last["t"], last["pct"] = time.time(), pct
        try:
            sv.patch(TABLE, {"id": j["id"]}, {"progress": pct, "progress_text": text})
        except Exception as ex:
            log("진행률 알림 실패(무시):", str(ex)[:80])
    STATE["s"] = "working"
    heartbeat(sv, "working")
    tmp = tempfile.mkdtemp(prefix="job_", dir=work_dir())
    try:
        ext = os.path.splitext(j.get("src_name") or "a.dwg")[1].lower() or ".dwg"
        src = os.path.join(tmp, "src" + ext)
        progress(2, "도면 받는 중", True)
        sv.download(BUCKET, j["src_path"], src)
        res = convert(src, j["job_no"], parts_of(sv, j["job_no"]), os.path.join(tmp, "out"), progress, j.get("src_name"))
        base = "convert/%s/" % j["id"]
        progress(90, "PDF 결과 올리는 중", True)
        sv.upload(BUCKET, base + "pdf.zip", res["pdf_zip"], "application/zip")
        progress(95, "가공용 결과 올리는 중", True)
        sv.upload(BUCKET, base + "cad.zip", res["cad_zip"], "application/zip")
        summary = {k: res[k] for k in ("sheets", "step_auto", "step_files", "dxf_files", "pdf_files", "cancelled")}
        summary["rows"] = res["rows"][:300]
        msg = "도곽 %d장 → PDF %d · STEP %d (자동 %d) · DXF %d" % (res["sheets"], res["pdf_files"], res["step_files"], res["step_auto"], res["dxf_files"])
        if res.get("cancelled"):
            msg += " · 취소도면 %d장 제외" % res["cancelled"]
        summary["shape"] = res.get("shape_note") or ""
        if res.get("shape_png"):   # v441: 제작진행현황 「제품형상」 — 비어 있는 계획에만 넣는다
            progress(98, "제품형상 등록 중", True)
            try:
                n = put_shape(sv, j["job_no"], res["shape_png"])
                summary["shape"] += " → 계획 %d건에 등록" % n if n else " → 이미 그림이 있거나 제작계획이 없어 넣지 않음"
                if n:
                    msg += " · 제품형상 등록"
            except Exception as ex:
                summary["shape"] += " → 등록 실패: %s" % str(ex)[:80]
                log("제품형상 등록 실패(무시):", str(ex)[:120])
        if res.get("shapes"):   # v474: 사내외가공 발주 「입체보기」용 부품 형상
            try:
                summary["shapes"] = put_part_shapes(sv, j["job_no"], res["shapes"])
                msg += " · 입체 형상 %d" % summary["shapes"]
            except Exception as ex:
                log("부품 형상 등록 실패(무시):", str(ex)[:120])
        sv.patch(TABLE, {"id": j["id"]}, {"status": "done", "message": msg, "pdf_path": base + "pdf.zip", "cad_path": base + "cad.zip",
                                          "summary": summary, "finished_at": now(), "progress": 100, "progress_text": "완료"})
        log("완료", msg)
    except Exception as ex:
        log("실패", ex)
        traceback.print_exc()
        try:
            sv.patch(TABLE, {"id": j["id"]}, {"status": "error", "message": str(ex)[:400], "finished_at": now()})
        except Exception:
            pass
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
        STATE["s"] = "idle"
        heartbeat(sv, "idle")   # 끝나면 바로 '대기' 로
    return True


def read_cfg():
    p = os.path.join(HERE, "config.ini")
    c = configparser.ConfigParser()
    if not c.read(p, encoding="utf-8"):
        raise SystemExit("config.ini 가 없습니다 — config.sample.ini 를 config.ini 로 복사해 아이디/비밀번호를 적으세요.")
    s = c["server"]
    for k in ("url", "key", "user", "password"):
        if not s.get(k) or "여기에" in s.get(k):
            raise SystemExit("config.ini 의 [server] %s 를 채우세요." % k)
    out = {k: s.get(k).strip() for k in ("url", "key", "user", "password")}
    out["base"] = (s.get("base") or "").strip() or DEFAULT_BASE
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--once", action="store_true")
    ap.add_argument("--file")
    ap.add_argument("--job", default="TEST")
    ap.add_argument("--parts", help="시험용: 부품 목록 JSON 파일")
    ap.add_argument("--out", default=".")
    a = ap.parse_args()
    if a.file:
        rows = json.load(open(a.parts, encoding="utf-8")) if a.parts else []
        res = convert(a.file, a.job, rows, a.out)
        with open(os.path.join(a.out, "%s_형상.json" % safe(a.job)), "w", encoding="utf-8") as f:
            json.dump(res.get("shapes") or {}, f, ensure_ascii=False, separators=(",", ":"))
        print(json.dumps({k: (len(v) if k == "shapes" else v) for k, v in res.items() if k != "rows"}, ensure_ascii=False))
        for r in res["rows"]:
            print(r)
        return
    cfg = read_cfg()
    self_update(cfg["base"])
    sv = Server(cfg)
    sv.login()
    log("도면변환 프로그램 v%s 시작 — 웹 [도면변환] 화면에서 DXF 를 올리면 여기서 변환합니다. (끝내려면 이 창을 닫으세요)" % VERSION)
    threading.Thread(target=heartbeat_loop, args=(sv,), daemon=True).start()
    last_up = time.time()
    while True:
        try:
            if not a.once and time.time() - last_up > 6 * 3600:   # 6시간마다 새 버전 확인 (쉬는 중일 때만)
                self_update(cfg["base"])
                last_up = time.time()
            did = process_one(sv)
            if a.once:
                break
            if not did:
                time.sleep(5)
        except KeyboardInterrupt:
            break
        except Exception as ex:
            log("오류 (30초 뒤 다시 시도):", ex)
            time.sleep(30)


if __name__ == "__main__":
    main()
