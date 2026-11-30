# Plumbers on Call CORP digital business card

The permanent printed QR points to [plumbersoncallcorp.com/card/antonio](https://plumbersoncallcorp.com/card/antonio). Keep the domain and `/card/antonio` route when updating this card or launching the main website.

The approved card is a standalone Next.js application. Its Vercel project is `poc-digital-card` under the BLACKSTONE team (`blackstone17`), running the Next.js preset on Node 24. The approved runtime file checksums are in [the source manifest](docs/approved-runtime-sha256.json). The production adapter serves the original font bytes and declared ranges locally to remove build-time requests to Google Fonts. Card routes, styles, data and artwork are identical to the approved checkpoint.

## Updating the card

1. Check out `release/poc-digital-card` and edit Antonio’s record in [lib/cards.ts](lib/cards.ts). Card actions and the downloadable [vCard](app/card/%5Bemployee%5D/contact.vcf/route.ts) read the same contact details. Keep `cardOrigin` and the `antonio` slug. The contact photo comes from the padded official wordmark in `public/card-assets/poc-contact-photo.jpg`.
2. Leave `website` unset while the main website is pending. This leaves **Website Coming Soon** disabled and omits the URL from the vCard. When the official site is ready, set `website` to its verified HTTPS destination.
3. Use Node 24 and run the commands below from `digital-card`. Review the deployment before announcing the change. Save a fresh test contact and confirm the fields and logo.

```sh
npm ci
npm run lint
npm run build
vercel link --yes --project poc-digital-card --scope blackstone17
vercel deploy --prod --yes --scope blackstone17
```

GitHub holds the release source, the approved checkpoint `poc-digital-card-v1.0.0`, and the production source at `poc-digital-card-v1.0.1`. The operator deploys explicitly to Vercel. To roll back, promote the last verified card deployment in Vercel or redeploy its production tag. Keep the official domain on the card project during rollback.

## DNS and recurring verification

- The official plural domain uses GoDaddy authoritative DNS. Use the apex web record Vercel prescribes for this project. Preserve Google Workspace MX records and existing mail authentication TXT records. The older singular domain and its website deployment are separate.
- Open the printed QR path over HTTPS on cellular or another off-network connection. Verify the name, phone and email destinations, the saved vCard photo and fields, Share, and the disabled website button. Preview metadata points to the same canonical route and `/card-assets/poc-social-card.png`.
- If the main website later moves to the plural domain, preserve the exact card URL, its vCard and asset paths, and HTTPS. Verify the card and vCard on the new routing before switching the domain. The printed QR can stay in circulation because it encodes the stable address.
