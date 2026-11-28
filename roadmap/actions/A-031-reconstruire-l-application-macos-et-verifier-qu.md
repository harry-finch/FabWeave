---
id: A-031
type: tester
titre: "Reconstruire l'application macOS et vérifier qu'elle marche toujours avec la CSP"
element: R-010
statut: a-faire
cree: 2026-11-28
par: agent
fait:
---

R-010 fait le 28/11/2026 : CSP ajoutée à la page (aucun script en ligne, aucune connexion extérieure, IPC de Tauri permis). Reconstruire (cd ui && npm run desktop) et lancer l'application : catalogue, calcul, export par le dialogue natif, ouverture d'un projet, dossier surveillé, fichiers récents. Si un dialogue ne s'ouvre plus ou que rien ne se calcule, c'est la CSP : le dire. Regarder aussi les tests de l'interface dans la CI (onglet Actions). Répondre : application inchangée à l'usage, ou ce qui casse.
