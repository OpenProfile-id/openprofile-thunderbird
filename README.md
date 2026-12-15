# OpenProfile for Thunderbird

Review public profile updates before applying individual fields to a local Thunderbird contact. The add-on supports English and German. Version 0.1.0 is a private test build for Thunderbird Desktop 140 and later.

## Try it

1. Download the XPI from [GitHub Actions](https://github.com/OpenProfile-id/openprofile-thunderbird/actions/workflows/check.yml).
2. In Thunderbird open **Add-ons and Themes**, use the gear menu and choose **Install Add-on From File**. Select the XPI and review the permissions. This build has no store listing or automatic update service.
3. Open **OpenProfile** from the toolbar. **See an example** demonstrates a change locally with fictional data. It makes no profile request and cannot save contacts.
4. Choose a writable local address book. Select an existing contact or create one. Enter a public username, ID or URL from [openprofile.id](https://openprofile.id/).
5. Select **Preview**. Review the name, company, job title, phone numbers, emails and permanent profile link. Only selected fields are applied. Saving a preview also acknowledges that profile revision.

New values in empty fields are selected initially. Replacements and removals require explicit selection. Existing unrelated phone numbers, email addresses, notes and custom vCard fields are retained. The stable profile ID keeps the link valid through username changes. Only one local contact can be linked to a given profile at a time. Link up to 100 profiles.

## Refresh and privacy

If enabled, Thunderbird checks linked profiles every six hours while running. The toolbar badge shows changes and unavailable connections. **Check all** runs the check on demand. **Review** opens a fresh comparison. Background checks never edit or delete contacts. **Unlink** removes the saved link and keeps the address book entry.

The add-on requests access to address books, local extension storage, alarms and HTTPS on openprofile.id. It sends a profile reference and optionally a conditional HTTP validator to the service. It never uploads your address book, notes or mail. The service receives the requester's IP address. Saved links, IDs, accepted values, a fingerprint and check status are stored in the local Thunderbird profile. Missing or unpublished profiles are marked unavailable. An existing local copy remains on the device.

Use a current published handle, stable ID or current URL. Redirects and unrelated origins are refused. CardBook and remote or read-only address books are outside this version's scope. Back up your address book before testing a preview build.

## Development

Run `node --test tests/*.test.js` with Node.js 24. After committing changes, run `bash bin/package.sh`. The output under `dist/` contains the extension files at the archive root.

The bundled unmodified [ical.js](https://github.com/kewisch/ical.js) 2.2.1 module comes from `ical.js@2.2.1/dist/ical.js` on npm. See [the bundled MPL 2.0 text](extension/vendor/ICAL-LICENSE.txt). No runtime CDN or external library requests are used.
