(function(){
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // mobile menu
  var btn = document.querySelector('.plusbtn');
  if (btn) {
    btn.addEventListener('click', function(){
      var open = document.documentElement.classList.toggle('menu-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.querySelectorAll('.mmenu a').forEach(function(a){
      a.addEventListener('click', function(){ document.documentElement.classList.remove('menu-open'); btn.setAttribute('aria-expanded','false'); });
    });
  }

  // desktop nav: close the dropdown after a click so it doesn't stay open on focus
  document.querySelectorAll('.pill a').forEach(function(a){
    a.addEventListener('click', function(){ a.blur(); });
  });

  // diagrams send a pulse once when they scroll into view
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function(es){
      es.forEach(function(e){ if (e.isIntersecting) { e.target.classList.add('live'); io.unobserve(e.target); } });
    }, {threshold: .6});
    document.querySelectorAll('.fig').forEach(function(f){ io.observe(f); });
  }

  // lightbox
  var lb = document.getElementById('lb');
  if (lb) {
    var lbi = lb.querySelector('img'), lbp = lb.querySelector('p');
    document.querySelectorAll('.zoom').forEach(function(b){
      b.addEventListener('click', function(){
        var im = b.querySelector('img'), cap = b.parentNode.querySelector('figcaption');
        lbi.src = im.dataset.full || im.currentSrc || im.src; lbi.alt = im.alt; lbp.textContent = cap ? cap.textContent : ''; lb.showModal();
      });
    });
    lb.querySelector('button').addEventListener('click', function(){ lb.close(); });
    lb.addEventListener('click', function(e){ if (e.target === lb) lb.close(); });
  }

  // 3D models: a still picture until someone asks for the live one
  document.querySelectorAll('.m3').forEach(function(f){
    var go = document.createElement('button'), msg = f.querySelector('.m3s');
    go.type = 'button'; go.className = 'm3go'; go.innerHTML = '<span>View in 3D</span>';
    go.setAttribute('aria-label', 'View in 3D: ' + f.dataset.label);
    go.addEventListener('click', function(){
      go.remove(); msg.textContent = 'Loading 3D model\u2026';
      import('./3d/viewer.js?v=2').then(function(v){ v.start(f); }, function(){ msg.textContent = "The 3D model couldn't load. Reload the page to try again."; });
    });
    f.querySelector('.m3v').appendChild(go);
  });
})();
