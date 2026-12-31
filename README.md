<img src="app/largeIcon.png" width="100" alt="Renew TV icon">

# Renew for LG webOS TV

[Download the latest IPK](https://github.com/danzig666/webos-renew/releases/latest) · [Builds](https://github.com/danzig666/webos-renew/actions)

**153 KiB download · No continuous polling · One IPK for modern and legacy webOS TVs**

Renew checks your LG Developer Mode session daily. When seven days or less remain, it requests an extension and verifies that LG added time. After setup, you can close the app and turn off your computer.

## webOS TV compatibility

**webOS 5.x, 6.x and 22 or later** are the main targets. **webOS 1.x through 4.x** are experimental. Install the same IPK on every version. Renew automatically selects the Rust WebAssembly module or an ES5 translation of that same module.

| webOS TV version | Renewal engine | Desktop runtime tested with simulated TV services |
| --- | --- | --- |
| **22 and newer** | WebAssembly with ES5 fallback | Modern Node.js |
| **5.x and 6.x** | WebAssembly with ES5 fallback | Node.js 8.12.0 |
| **3.x and 4.x** · Experimental | ES5 | Node.js 0.12.2 |
| **1.x and 2.x** · Experimental | ES5 with Promise fallback | Node.js 0.10.15 and 0.10.25 |

**Physical TV testing is still pending.** No minimum firmware version is confirmed. Older TVs may lack the Developer Mode app, token access, background scheduling or compatible HTTPS support. See LG’s [service runtime versions](https://webostv.developer.lge.com/develop/guides/js-service-basics) and [web engine versions](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine).

Keep a separate expiry reminder until you’ve seen a verified renewal on your TV. An expired session can remove sideloaded apps.

## Low resource use

- **Small download.** The [v1.2.0 IPK](https://github.com/danzig666/webos-renew/releases/tag/v1.2.0) is 156,392 bytes including HTTPS certificates and legacy support. The compiled Rust WebAssembly module is 1,267 bytes.
- **No continuous polling.** webOS Activity Manager schedules an hourly wake. Renew reads the saved schedule and returns immediately if no check is due. The dashboard can stay closed.
- **One LG request per day for a healthy session.** A renewal adds two requests, one to extend the session and one to verify it. Refreshing the dashboard reads local data only.
- **Limited storage and network use.** Renew keeps one small status file and rejects LG responses larger than 16 KiB. It needs no external scheduler, relay or companion app.

Package sizes describe the download and its contents. CPU and RAM use on a physical TV have not been measured.

## Screenshots

The dashboard shows the estimated time left, the last check, the last verified renewal and when the next check is due. **Refresh status** reads saved activity without contacting LG. Times use the TV clock.

![Dashboard showing 27 days and 10 hours remaining and the next scheduled check](preview.png)

These browser captures use simulated session data. Select a screenshot to view it at full size.

| First launch | Renewal verified |
| --- | --- |
| [![Renewal off with Enable renewal selected](docs/screenshots/off.png)](docs/screenshots/off.png) | [![LG confirmed a longer session, with the renewal time shown](docs/screenshots/renewed.png)](docs/screenshots/renewed.png) |
| **Automatic retry** | **Expired session** |
| [![An incomplete check with the next retry time](docs/screenshots/retry.png)](docs/screenshots/retry.png) | [![Expired session with instructions to sign in through LG Developer Mode](docs/screenshots/expired.png)](docs/screenshots/expired.png) |

## Set up

1. Sign in to LG's Developer Mode app and confirm your session is active. [LG setup guide](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app)
2. Download the `.ipk` from Releases. Install it with webOS Dev Manager or run `ares-install -d YOUR_TV io.github.danzig666.renew_1.2.0_all.ipk` on a configured computer.
3. Launch **Renew** and choose **Enable renewal** with the remote. Leave the TV online for the first check. Close the app once the result appears. Use only one renewal tool at a time.
4. Reopen it the next day and check that **Last check** advances without opening the app to trigger it. **Refresh status** reads saved results. Confirm the extended hours in LG Developer Mode after the first renewal.

Disable renewal before uninstalling. Check the setting again after updating or reinstalling. The app cannot revive an expired session or run while the TV is powered down.

## Renewal behavior and privacy

- Healthy sessions are checked daily. Failed checks back off for 15 minutes, 1 hour, 6 hours and then a day, subject to the next hourly wake. Actual times depend on webOS.
- Only a successful reset followed by an increase of more than 60 seconds counts as **Renewal verified**. A changed token stops the attempt.
- **Session unavailable** means the service could not read a valid token. Check LG Developer Mode, then disable and re-enable Renew. **Session unconfirmed** means the reply did not confirm the expected result. Check LG's displayed time manually.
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

The build installs pinned dependencies with npm ci. It checks ES5 syntax, tests both Rust backends and simulates network and scheduling failures. It then builds the IPK, unpacks it and tests the packaged UI and service. Output is in `dist/`. The GitHub workflow builds on main, pull requests and manual runs. Push a matching version tag such as `v1.2.0` to publish the tested IPK and SHA256SUMS.

## Credits and licensing

Adapted from [Clean Your TV's renewal service](https://github.com/Razdva122/clean-your-tv-lg-webos/tree/5465f9bcd366f070336a44f36f374a181fcb07c5/renewal-service), including its HTTPS transport and scheduling pattern. See [MIT license](LICENSE). The Mozilla CA bundle is distributed under [MPL 2.0](service/ca-LICENSE.txt). The bundled promise-polyfill includes its MIT license in the IPK. Independent project, unaffiliated with LG.
