// Thème appliqué avant le premier affichage (choix mémorisé, sinon thème du
// système). Fichier séparé plutôt qu'en ligne : la CSP n'autorise aucun
// script en ligne.
try {
  var c = localStorage.getItem('fabweave.theme.v1');
  var light = c === 'light' || (c !== 'dark' && matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
} catch (e) {}
