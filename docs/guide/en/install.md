# Install

Installers are published together for each version on the repository's [Releases](https://github.com/harry-finch/FabWeave/releases) page. They are **not signed**: each system asks for a confirmation on first launch.

## macOS (Apple Silicon)

1. Download `FabWeave_<version>_aarch64.dmg`, open it and drag FabWeave into Applications.
2. On first launch, macOS refuses to open an app that is not notarised: **right-click › Open** on FabWeave, then confirm. On recent macOS versions, go to **System Settings › Privacy & Security** instead and choose **Open Anyway**.
3. If macOS says the app is "damaged", run in the Terminal:

   ```bash
   xattr -dr com.apple.quarantine /Applications/FabWeave.app
   ```

## Windows

1. Download `FabWeave_<version>_x64-setup.exe` (per-user install, no administrator rights).
2. SmartScreen shows "Windows protected your PC": choose **More info**, then **Run anyway**.

## Linux

- **AppImage**: download `FabWeave_<version>_amd64.AppImage`, make it executable (`chmod +x`), then run it.
- **Debian, Ubuntu**: `sudo apt install ./FabWeave_<version>_amd64.deb`.

## Application data

Your models ("My models"), your profiles and your preferences stay on the computer, specific to the application. To take them to another computer, export the library (see [Projects and library](projects.md)).

[Contents](README.md) · [Getting started →](start.md)
