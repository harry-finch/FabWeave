---
id: R-010
titre: "Audit technique, lot 3"
resume: "Moteur relançable après une panne, aperçu et export liés à la même révision, tests de l'interface (Playwright) dans la CI, CSP."
statut: specifiee
cree: 2026-11-02
maj: 2026-11-28
livree:
---

## But

L'audit technique (AUDIT-01) a relevé que le moteur, s'il tombe en panne, laisse l'interface en attente sans le dire, que l'aperçu et l'export ne sont pas liés au même état du document, que l'interface n'a aucun test automatique et que l'application n'a pas de politique de sécurité du contenu. Ce lot rend l'application récupérable après une panne, garantit qu'on exporte ce qu'on voit, et protège l'interface par des tests et une CSP.

## Inclus

- **Moteur relançable (AUD-007)** : une panne du Worker (chargement du WebAssembly, erreur pendant un calcul ou un export) rejette toutes les demandes en cours, l'interface le dit et propose « Relancer le moteur » ; aucune promesse ne reste pendante.
- **Révisions (AUD-008)** : chaque calcul porte la révision du document ; une réponse périmée est ignorée ; l'export attend la synchronisation et refuse un état différent de celui affiché (bouton désactivé pendant un calcul en cours).
- **Tests de l'interface** : Playwright, navigateur sans fenêtre, sur la version de développement : ouverture, catalogue, curseur et calcul, export d'un G-code (contenu vérifié), projet enregistré puis rouvert, bibliothèque exportée puis importée, stockage plein simulé (bandeau), panne simulée du moteur puis relance. Lancés par la CI.
- **CSP** : politique de sécurité du contenu dans l'application de bureau et la page web : scripts et WebAssembly de l'application seulement, aucune connexion vers l'extérieur ; aucune fonction ne régresse (vérifié par les tests).

## Hors périmètre

- Notarisation macOS et signature des installeurs (non retenues le 28/11/2026).
- Optimisations de performance de l'audit, faute de mesure.

## Dépendances

Aucune. CI de R-009.

## Critères d'acceptation

- Panne simulée du Worker pendant un export : le message s'affiche, l'export est rejeté, « Relancer » rend l'application utilisable (test Playwright).
- Réponse de calcul retardée artificiellement puis changement de profil : l'aperçu et l'export correspondent au dernier état (test).
- Les scénarios Playwright passent localement et dans la CI.
- CSP active : aucun avertissement de CSP dans la console pendant les tests ; une ressource externe est bloquée.
- `cargo test --workspace`, Clippy et `npm run check` sans erreur.

## Vérifications de l'utilisateur

- Regarder les tests de l'interface passer dans la CI.
- Utiliser l'application macOS reconstruite : rien ne doit avoir changé à l'usage.

## Source

Spécification écrite d'après les choix de l'utilisateur du 28/11/2026 (questions groupées), qui a demandé d'enchaîner le développement sans relecture séparée.
