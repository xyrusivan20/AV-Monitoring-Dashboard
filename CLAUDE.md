# AV Nexus: mga tuntunin sa repo na ito

Dashboard ng AV team ng DOST-STII. Basahin muna ito bago gumalaw ng kahit ano.
**Public ang repo na ito.** Bawal dito ang email, pangalan ng kliyente, totoong datos, token, o ang `.gs` na file.

## Ano ang nasaan

| Bahagi | Nasaan |
|---|---|
| Buong app (React 19, Vite, Tailwind 4) | `src/App.tsx`. Isang malaking file, sinasadya. Ang style ay nasa `AV_CSS`, sa dulo ng file. |
| Mga tuntunin at computation | `src/features/*.ts`. Purong TypeScript: walang React, walang import mula sa App.tsx. |
| Tests ng mga tuntunin | `tests/*.test.ts` |
| Server | `AVNexus.gs`, `AVNexusConfig.gs`, `FormsBridge.gs` sa Google Apps Script. WALA sila rito; si Xyrus ang nagpe-paste. Sa Apps Script, `Code.gs` ang pangalan ng `AVNexus.gs`. Huwag itong i-paste sa `AVNexusConfig.gs`: iisa ang scope nila, kaya titigil ang buong script. |
| Deploy | Vercel, awtomatiko mula sa `main`. May preview ang bawat pull request. |

| File sa `src/features` | Saklaw |
|---|---|
| `workflow.ts` | Sino ang puwedeng maglipat ng request, at saan |
| `saves.ts` | Ang binago lang ang isinusulat; pagsasama ng crew |
| `dedupe.ts` | Kailan doble ang isang request |
| `tracker.ts` | Nasaan na ang request at sino ang may hawak |
| `team.ts` | Sino ang nasa team, mula kailan |
| `accomplishments.ts` | Buwanang bilang, target, at taon ng ulat |

## Mga tuntuning hindi binabago nang hindi sinasabi

1. **Approval:** SRS II (evaluate), saka Supervising SRS (endorse), saka Division Chief (approve). Walang daan na lumalaktaw. Ang "Approved" sa online form ay OK lang ng SRS II.
2. Ang `MOVES` sa `workflow.ts` at ang `CHAIN_MOVES` sa `AVNexus.gs` ay dapat magkapareho. Kapag binago ang isa, baguhin ang dalawa.
3. **Served** = aprubado AT naihatid. Iisang kahulugan sa lahat ng pahina.
4. **Isang request, isang record.** Doble ang parehong sagot sa form, o parehong pamagat, petsa at opisina.
5. Requests = served + declined + cancelled o moved + still open. Dapat laging tumama ito.
6. Ang staffing at mga ulat ay sumusunod sa dami ng tao SA PANAHONG iyon, hindi sa dami ngayon.
7. Walang iniimbentong petsa, tao, dahilan o target. Kapag wala, sabihing wala.
8. Initials lang ang ipinapakita sa tao, walang larawan. Ang cover photo ay `public/cover-1800.webp` at `public/cover-900.webp`.

## Paano gumawa

- Gumawa ng branch at pull request. Huwag mag-push sa `main`. Si Xyrus ang nagme-merge.
- Patch lang. Huwag i-reformat, hatiin o isulat muli ang `App.tsx`. Walang Prettier.
- Panatilihin ang mga Tagalog na komento, at ipaliwanag sa komento kung BAKIT.
- Huwag baguhin ang pangalan ng server action, payload field, status, storage key o URL.
- Walang bagong UI o chart library.
- Bagong style: sa dulo ng `AV_CSS`. Bawal doon ang backslash at ang `${`.
- Mga salita sa screen: simpleng English, pangungusap, walang jargon.
- Unahin ang phone (390 px), saka laptop.
- Kapag may babaguhin sa server: ibigay kay Xyrus ang buong `.gs` na file, at sabihin kung alin sa dalawang deployment ang ia-update. Dapat gumana pa rin ang app sa lumang server habang hindi pa ito nade-deploy.

## Bago sabihing tapos na

```bash
npm run lint         # TypeScript
npm test             # mga tuntunin at computation
npm run build
npm run lock:check   # nagbago ba ang logic na hindi dapat?
```

Kapag SADYANG binago ang logic: `npm run lock:baseline`, at isulat ang dahilan sa commit message.

Subukan ang apat na papel (admin o SRS II, Supervising SRS, Division Chief, AV staff) sa phone at laptop. Huwag mag-save sa live na sheet habang sinusubukan.
