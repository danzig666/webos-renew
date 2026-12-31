<img src="app/largeIcon.png" width="100" alt="Renew TV icon">

# Renew for LG webOS TV

[Download the latest IPK](https://github.com/danzig666/webos-renew/releases/latest) · [Builds](https://github.com/danzig666/webos-renew/actions)

Renew checks the LG Developer Mode session on your TV and requests an extension when seven days or less remain. It runs locally. No PC, relay, hosted cron job, or Clean Your TV installation is needed after setup.

**Hardware validation pending.** Targets webOS TV 22 and newer with WebAssembly enabled in the TV's Node service runtime. Tests use synthetic sessions. Firmware can restrict token access, service storage, scheduled callbacks or TLS. Keep a separate expiry reminder until you have observed a verified renewal on your TV. Expiry can remove sideloaded apps.

![Renew dashboard with example session data](preview.png)

The home screen shows the last check and its outcome, the last verified extension and when the next check is due. Remaining time is estimated from LG’s last reading when you open or refresh the app. Refreshing reads saved activity without contacting LG. Times use the TV clock. The preview uses simulated data.

## Set up

1. Sign in to LG's Developer Mode app and confirm your session is active. [LG setup guide](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app)
2. Download the `.ipk` from Releases. Install it with webOS Dev Manager or run `ares-install -d YOUR_TV io.github.danzig666.renew_1.1.0_all.ipk` on a configured computer.
3. Launch **Renew** and choose **Enable renewal** with the remote. Leave the TV online for the first check. Close the app once the result appears. Use only one renewal tool at a time.
4. Reopen it the next day and check that **Last check** advances without opening the app to trigger it. **Refresh status** reads saved results. Confirm the extended hours in LG Developer Mode after the first renewal.

Disable renewal before uninstalling. Check the setting again after updating or reinstalling. The app cannot revive an expired session or run while the TV is powered down.

## What runs

A dependency-free Rust core compiled to WebAssembly validates the session token, parses LG's remaining time, selects the next operation, verifies extensions and computes retry delays. A JavaScript service uses the [TV's built-in runtime](https://webostv.developer.lge.com/develop/guides/js-service-basics) for Luna, files and HTTPS. There is no resident polling loop. The UI can close while webOS manages the hourly activity.

- Healthy sessions are checked daily. Failed checks back off for 15 minutes, 1 hour, 6 hours and then a day, subject to the next hourly wake. Actual times depend on webOS.
- Only a successful reset followed by an increase of more than 60 seconds counts as **Renewal verified**. A changed token stops the attempt.
- **Session unavailable** means the service could not read a valid token. Check LG Developer Mode, then disable and re-enable Renew. **Could not verify session** means the reply did not confirm the expected result. Check LG's displayed time manually.
- The service reads `/var/luna/preferences/devmode_enabled` locally and sends the token in HTTPS requests only to `developer.lge.com`. It rejects redirects, oversized replies and invalid certificates. Local state stores status, timing, remaining seconds and a retry counter. No token, account password or analytics are stored by Renew.

## Build and test

On Linux with stable Rust, Node 22, Python 3, GNU tar and npm installed, run

```sh
rustup target add wasm32-unknown-unknown
rustup component add clippy rustfmt
npm install -g @webos-tools/cli@3.2.6 --ignore-scripts
ares-config --profile tv
bash build.sh
```

The build checks Rust and the compiled module, exercises mocked network and activity failures, builds the IPK, then unpacks it and runs the packaged UI and service against test doubles. Output is in `dist/`. The GitHub workflow builds on main, pull requests and manual runs. Push a matching version tag such as `v1.1.0` to publish the tested IPK and SHA256SUMS.

## Credits and licensing

Adapted from [Clean Your TV's renewal service](https://github.com/Razdva122/clean-your-tv-lg-webos/tree/5465f9bcd366f070336a44f36f374a181fcb07c5/renewal-service), including its HTTPS transport and scheduling pattern. See [MIT license](LICENSE). The Mozilla CA bundle is distributed under [MPL 2.0](service/ca-LICENSE.txt). Independent project, unaffiliated with LG.
