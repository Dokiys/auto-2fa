# Auto 2FA

[简体中文](README.md) · [Download](https://github.com/Dokiys/auto-2fa/releases/latest) · [Privacy](PRIVACY.en.md)

Auto 2FA is a local TOTP authenticator for Chrome. Open a code field on an approved HTTPS site and select an account to fill its code. You always choose the account, even when there is only one match. The extension does not submit the form. A site may submit it automatically.

## Install and update locally

1. Open [GitHub Releases](https://github.com/Dokiys/auto-2fa/releases/latest) and download the **Assets** file named `Auto-2FA-<version>.zip`, such as `Auto-2FA-1.1.0.zip`. The automatic **Source code** archives require a build.
2. Extract the ZIP to a permanent folder. Open `chrome://extensions/` and enable **Developer mode**.
3. Choose **Load unpacked**, select the folder containing `manifest.json` and pin Auto 2FA to the toolbar.

**Back up before updating.** Update manually by replacing files in the same folder and reloading the existing extension. Uninstalling clears local accounts. A different folder or a Web Store install may have a different ID and separate storage. Keep the original authenticator until you verify the new one.

## Chrome Web Store screenshots

Click a verification field, check the domain and choose an account.

![Choose a work or personal account in a demo site's verification field](docs/screenshots/en/01-fill.png)

| Import, edit and reorder accounts | Review the risks of exporting plaintext |
| --- | --- |
| ![QR import and the list of local accounts](docs/screenshots/en/02-accounts.png) | ![Confirmation of account count and exposure of long-term keys](docs/screenshots/en/03-backup.png) |

The 1280 × 800 originals use demo accounts. View the [English](docs/screenshots/en) and [Simplified Chinese](docs/screenshots/zh-CN) screenshots.

## Language and accounts

Open **Manage & back up** and choose **Follow Chrome**, **English** or **简体中文**. If the current interface is Chinese, open **管理与备份** and select **English** at the top. Automatic mode uses Simplified Chinese for Chinese browser locales and English otherwise. Extension UI preferences stay on the device. Chrome controls its own permission dialogs and extension metadata.

- Add a Base32 key manually or paste one `otpauth://totp/` URI per line. Preview the import, review the details and save. TOTP supports SHA1, SHA256 and SHA512 with 6–8 digits. HOTP and proprietary backup formats are unsupported.
- Choose, drop or paste a QR image. To scan a visible webpage, open the toolbar and choose **Scan QR**, then select the QR area. Successful QR scans add the account immediately. Identical entries are skipped.
- Click a card to copy its current code. Hover to show a QR code for migration. Keep QR codes private because they contain the long-term key. Press Escape to dismiss the QR code. Clear search and drag cards to reorder. The pencil opens the editor, where you can delete an account.
- Protect your Chrome profile. The vault uses AES-GCM and a non-extractable key stored locally in IndexedDB. There is no master password. Anyone using this profile can view codes, display QR codes and export secrets.

## Site access

For the narrowest permissions, edit an account, enter an HTTPS origin such as `https://example.com` with no path and approve the host. The extension matches the exact origin including non-default ports. It runs in the top frame. Some custom fields or frames may require copying a code.

**Enable site discovery** is optional and asks Chrome for all HTTPS sites. On a site without a match, click a code field to see unlinked accounts. Verify the domain. Choosing an account links it and fills the code. Escape dismisses the menu. Page scripts can read a filled code. With no unlinked accounts, registration is limited to authorized linked hosts. The grant remains until revoked, so discovery can resume after you add an unlinked account.

Choose **Turn off site discovery** to revoke the broad grant. Existing links remain. Chrome may remove separate host grants as well. Review the hosts listed under **Allow linked sites**, or re-authorize individual hosts in the editor. Copying codes still works without host access.

## Backups

**Export standard backup** exports all accounts as unencrypted UTF-8 text. Confirm the risk and select **Export plaintext**. Choose a private, encrypted location outside synced folders. If a native picker is unavailable, the dialog tells you that the browser will download the file. Delete temporary copies after migration.

**Open standard backup** accepts up to 4 MiB and 1,000 entries per import. Split larger files between complete lines. Malformed records block the batch. Duplicates are skipped. Site links are excluded. Back up before uninstalling and never send secrets to support.

## Development and releases

Use Node.js 26 and pnpm 11.25.0. Run `pnpm install --frozen-lockfile`, then `pnpm dev` for development or `pnpm build` to load `.output/chrome-mv3` locally.

- Run `pnpm check` and `pnpm test` for type checks and unit tests.
- After `pnpm exec playwright install chromium --no-shell` and `pnpm build`, run `pnpm test:browser`. The browser suite uses disposable profiles, synthetic sites and public test keys.
- Use `pnpm zip` to build `.output/Auto-2FA-<version>.zip` and `python3 scripts/verify-release.py` with Python 3.9+ to check the archive, manifest, permissions and locales.
- Commit the new version in `package.json` and push the corresponding tag, for example `v1.1.0`. Every tag push triggers [GitHub Actions](.github/workflows/release.yml) to check types, run unit tests, build and validate the ZIP, then attach it and its SHA-256 checksum to the GitHub Release. Chrome Web Store submission is separate.
- To publish an existing tag, open **Actions → Release Chrome extension → Run workflow**. Choose `main` and enter the tag name. The workflow checks out that tag and updates the matching release assets. When adding the workflow for the first time, push the default branch before pushing the tag separately.
