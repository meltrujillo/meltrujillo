(function(){
  var cont=document.getElementById('pergamino');
  var sello=document.getElementById('sello');
  var hoja=document.getElementById('pergamino-hoja');
  if(!cont||!sello||!hoja) return;
  function poner(abierto){
    cont.classList.toggle('is-open',abierto);
    sello.setAttribute('aria-expanded',abierto?'true':'false');
    sello.setAttribute('aria-label',abierto?'Cerrar las preguntas frecuentes':'Abrir las preguntas frecuentes');
    if(abierto){hoja.removeAttribute('inert');}else{hoja.setAttribute('inert','');}
  }
  sello.addEventListener('click',function(){ poner(!cont.classList.contains('is-open')); });
  if(location.hash==='#preguntas'){ poner(true); }
  window.addEventListener('hashchange',function(){ if(location.hash==='#preguntas'){ poner(true); } });
})();
