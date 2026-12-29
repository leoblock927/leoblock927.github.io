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

  // about statement: the words fill in as the page scrolls past
  var say = document.querySelector('.say');
  if (say && !reduce) {
    say.innerHTML = say.textContent.split(' ').map(function(w){ return '<span>' + w + '</span>'; }).join(' ');
    var words = say.children, busy = false;
    var fill = function(){
      busy = false;
      var r = say.getBoundingClientRect(), k = (innerHeight * .92 - r.top) / (innerHeight * .5);
      for (var i = 0; i < words.length; i++) words[i].classList.toggle('off', i / words.length >= k);
    };
    addEventListener('scroll', function(){ if (!busy) { busy = true; requestAnimationFrame(fill); } }, {passive: true});
    addEventListener('resize', fill); fill();
  }

  // lightbox
  var lb = document.getElementById('lb');
  if (lb) {
    var lbi = lb.querySelector('img'), lbp = lb.querySelector('p');
    document.querySelectorAll('.zoom').forEach(function(b){
      b.addEventListener('click', function(){
        var im = b.querySelector('img'), cap = b.parentNode.querySelector('figcaption');
        lbi.src = im.dataset.full || im.currentSrc || im.src; lbi.alt = im.alt; lbp.innerHTML = cap ? cap.innerHTML : ''; lb.showModal();
      });
    });
    lb.querySelector('button').addEventListener('click', function(){ lb.close(); });
    lb.addEventListener('click', function(e){ if (e.target === lb) lb.close(); });
  }

  // 3D models: a picture shows first and the live model takes its place when it's loaded.
  // The one on screen (or under the pointer) loads first, one at a time. Nothing draws while it sits still.
  var q = [].slice.call(document.querySelectorAll('[data-src]')), busy3d = false, near = [];
  function next3d(){
    if (busy3d || !near.length) return;
    var f = near.shift(); busy3d = true;
    q.splice(q.indexOf(f), 1);
    var go = function(){ busy3d = false; next3d(); };
    import('./3d/viewer.js?v=3').then(function(v){ return v.start(f); }).then(go, function(){ f.classList.add('err'); go(); });
  }
  function want(f, first){
    if (q.indexOf(f) < 0) return;
    var i = near.indexOf(f);
    if (i >= 0) { if (!first) return; near.splice(i, 1); }
    near[first ? 'unshift' : 'push'](f); next3d();
  }
  q.slice().forEach(function(f){
    f.addEventListener('pointerenter', function(){ want(f, true); });
    if (f.dataset.href) f.addEventListener('click', function(e){ if (e.target.tagName !== 'CANVAS') location.href = f.dataset.href; });
  });
  function watch(){
    if (!('IntersectionObserver' in window)) { q.slice().forEach(function(f){ want(f); }); return; }
    var see = new IntersectionObserver(function(es){
      es.forEach(function(e){ if (e.isIntersecting) { see.unobserve(e.target); want(e.target); } });
    }, {rootMargin: '300px'});
    q.forEach(function(f){ see.observe(f); });
  }
  if (document.readyState === 'complete') watch(); else addEventListener('load', watch);
})();
