---
id: A-008
type: tester
titre: "Essayer l'installeur Windows (NSIS)"
element: R-007
statut: a-faire
cree: 2026-11-12
par: agent
fait:
---

La v0.6 note l'application Windows « à essayer » : l'installeur NSIS (non signé) est construit par le workflow GitHub Actions de publication (release.yml, depuis le 28/11/2026 ; il remplace windows.yml), mais n'a jamais été exécuté (ni la construction, ni l'installeur). Le lancer (tag de pré-publication, voir R-011), installer sur un poste Windows. Observer : installation par utilisateur, chemin Téléchargements, WebGL, dépôt d'un .weave sous WebView2. Répondre : ce qui fonctionne.
