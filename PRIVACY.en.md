# Auto 2FA Privacy Policy

Version 1.1.0 · December 31, 2026 · [简体中文](PRIVACY.md)

Auto 2FA manages time-based one-time passwords (TOTP) in your current Chrome profile. It processes accounts, generates codes and reads QR images on your device. The developer operates no server that receives this information. Auto 2FA does not upload or sell this information, use it for advertising or analytics, track you, or sync accounts between devices.

## What the extension processes

- **Accounts**. Auto 2FA uses the issuer, account label (which may include a username or email), secret key, algorithm, number of digits and time period to generate codes. Account order, linked sites and language preferences help display and match accounts.
- **Sites and fields**. Opening the toolbar lets the extension read the active tab address to identify the site. On approved HTTPS pages, it checks the top-level origin, relevant input types, labels, hints, visibility, whether a field is empty, and focus or click events to offer account choices. It does not keep a browsing history. You can grant access to individual hosts.
- **Optional site discovery**. This feature requests access to all HTTPS sites. While you have unlinked accounts, the extension can look for code fields on new sites. If no account matches, clicking a code field can show unlinked accounts. Selecting one links the current site and fills the code. Turning off discovery revokes broad access while keeping the links. Chrome may ask you to allow individual sites again.
- **Images**. Choosing Scan QR captures the entire visible area of the active tab, which can include other private information. The extension passes that image through memory to a local selection screen. You can also select, drop or paste images. The original image is not saved in the account database. Valid TOTP accounts detected in images are saved locally without a second confirmation.

## Information you choose to share

- **Web forms**. A site can read a filled code and may submit a form automatically. Check the address bar and the domain in the menu. The extension does not give the website your long-term TOTP key.
- **Clipboard**. Clicking a toolbar account card copies its current code to the system clipboard. Clipboard history, sync services and other software with access may keep copies.
- **QR codes and backups**. A migration QR code contains one account’s secret. When you confirm a standard backup, the extension writes to your chosen destination or uses a browser download if the native picker is unavailable. The file includes all account labels, secret keys and TOTP settings. It excludes site links. The file is unencrypted. Anyone who gets it can generate your codes. Use private, encrypted storage outside synced folders and remove unnecessary copies. The extension cannot control system backups, shared folders or cloud sync.

## Storage, access and deletion

The extension stores account data encrypted with AES-GCM in IndexedDB. The non-extractable decryption key is also stored locally in the same profile. Your language preference is stored separately on the device. There is no master password. Anyone who can use your Chrome profile may view codes, display QR codes or export your keys.

You can edit or delete accounts, change linked sites and manage permissions in the extension or Chrome. Accounts remain until you delete them, clear extension data or uninstall the extension. Deleting an account does not revoke the key at the issuing website or remove exported files, clipboard entries or copies in other authenticators. If a key is exposed, reset two-step verification on the affected site.

## Contact

For general privacy questions, contact the developer via [GitHub Issues](https://github.com/Dokiys/auto-2fa/issues). Issues are public. Never post security vulnerability details, passwords, codes, backups, QR images or secret keys. Web Store users can also use the developer email on the Chrome Web Store listing.
