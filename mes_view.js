/* IP mes - 화면 보기 방식 (v411): 자동 / PC / 모바일
 * 모바일용 꾸밈은 <style data-mesm="(max-width:700px)" media="(max-width:700px)"> 처럼 따로 적는다.
 *   자동   : 적힌 폭 조건 그대로 (휴대폰이면 모바일, PC 면 PC)
 *   모바일 : 폭과 상관없이 항상 켠다
 *   PC     : 항상 끈다 (휴대폰에서는 메인 화면이 넓은 화면처럼 축소되어 보인다)
 * 고른 값은 이 기기(브라우저)에만 저장된다. */
(function(){
  var K='mes_view_mode';
  function mode(){try{var m=localStorage.getItem(K);return m==='pc'||m==='mobile'?m:'auto'}catch(e){return 'auto'}}
  function narrow(){try{return window.matchMedia('(max-width:700px)').matches}catch(e){return false}}
  function isMobile(){var m=mode();return m==='mobile'||(m==='auto'&&narrow())}
  function apply(){
    var m=mode();
    document.querySelectorAll('style[data-mesm]').forEach(function(s){
      s.media=m==='mobile'?'all':m==='pc'?'not all':s.getAttribute('data-mesm')});
    document.documentElement.classList.toggle('mes-m',isMobile());
    if(window.top===window){   /* 메인 화면: 휴대폰에서 PC 보기를 고르면 넓은 화면처럼 보이게 */
      var vp=document.querySelector('meta[name="viewport"]');
      if(vp)vp.setAttribute('content',m==='pc'&&Math.min(screen.width,screen.height)<800?'width=1280':'width=device-width,initial-scale=1');
    }
    try{window.dispatchEvent(new Event('mesview'))}catch(e){}
  }
  function set(m){
    try{if(m==='pc'||m==='mobile')localStorage.setItem(K,m);else localStorage.removeItem(K)}catch(e){}
    apply();
    for(var i=0;i<window.frames.length;i++){try{window.frames[i].MESVIEW&&window.frames[i].MESVIEW.apply()}catch(e){}}
  }
  window.MESVIEW={mode:mode,isMobile:isMobile,apply:apply,set:set};
  apply();
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',apply);
  window.addEventListener('storage',function(e){if(!e||e.key===K)apply()});
  window.addEventListener('resize',function(){document.documentElement.classList.toggle('mes-m',isMobile())});
})();
