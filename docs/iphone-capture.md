# iPhone capture: "Hey Siri, add to inbox"

Adds a line to Life's Inbox from Siri, the Action button or a Home Screen icon, without opening the app. It uses an iOS Shortcut that sends the text to the app with a personal capture token.

## 1. Make a token

1. In the app: **Settings → iPhone capture → Make token** (name it after the device).
2. Copy the token (`lc_…`). It is shown once; the app keeps only a hash. Lost it? Make a new one and revoke the old one.

A token can only add items to your inbox. It can't read anything, and revoking it stops it at once. You can have five active tokens.

## 2. Build the Shortcut

In the Shortcuts app, tap **+** and name the shortcut **Add to inbox** (Siri uses this name).

1. **Dictate Text** (or **Ask for Input** to type instead).
2. **Get Contents of URL**
   - URL: `https://<your app>/hooks/life/inbox` (shown on the iPhone capture page)
   - Method: **POST**
   - Headers: `Authorization` = `Bearer lc_…` (the word Bearer, a space, the token)
   - Request Body: **JSON**, one Text field `title` = the dictated text. Optional: a Text field `notes`.
3. Optional: **Show Notification** "Added to inbox".

Say "Hey Siri, add to inbox", then the item. It shows in **Life → Lists → Inbox**, marked "via Siri" when you process it.

## Answers

| Status | Meaning                                                     |
| ------ | ----------------------------------------------------------- |
| 201    | Saved to the inbox                                          |
| 400    | Missing or too long title (200 characters) or notes (4,000) |
| 401    | Token missing, wrong or revoked (the same answer for each)  |
| 413    | Body over 6 KB                                              |
| 429    | Too many: 10 a minute, 100 a day                            |

A plain-text body works too (the whole body becomes the title).

## Privacy

The endpoint logs nothing: no Authorization header, no body. Only the token's SHA-256 is stored.
