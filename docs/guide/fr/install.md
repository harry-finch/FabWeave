# Installer

Les installeurs sont publiés ensemble à chaque version sur la page [Releases](https://github.com/harry-finch/FabWeave/releases) du dépôt. Ils ne sont **pas signés** : chaque système demande une confirmation au premier lancement.

## macOS (Apple Silicon)

1. Télécharger `FabWeave_<version>_aarch64.dmg`, l'ouvrir et glisser FabWeave dans Applications.
2. Au premier lancement, macOS refuse d'ouvrir une application non notarisée : faire un **clic droit › Ouvrir** sur FabWeave, puis confirmer. Sur les versions récentes de macOS, aller plutôt dans **Réglages Système › Confidentialité et sécurité** et choisir **Ouvrir quand même**.
3. Si macOS dit l'application « endommagée », lancer dans le Terminal :

   ```bash
   xattr -dr com.apple.quarantine /Applications/FabWeave.app
   ```

## Windows

1. Télécharger `FabWeave_<version>_x64-setup.exe` (installation pour l'utilisateur, sans droits administrateur).
2. SmartScreen affiche « Windows a protégé votre ordinateur » : choisir **Informations complémentaires**, puis **Exécuter quand même**.

## Linux

- **AppImage** : télécharger `FabWeave_<version>_amd64.AppImage`, le rendre exécutable (`chmod +x`), puis le lancer.
- **Debian, Ubuntu** : `sudo apt install ./FabWeave_<version>_amd64.deb`.

## Données de l'application

Vos modèles (« Mes modèles »), vos profils et vos préférences restent sur le poste, propres à l'application. Pour les emporter sur un autre poste, exporter la bibliothèque (voir [Projets et bibliothèque](projects.md)).

[Sommaire](README.md) · [Prise en main →](start.md)
