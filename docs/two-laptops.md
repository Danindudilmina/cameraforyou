# Working on Camera For You from two laptops (Mac and Dell)

This guide is for the owner. It sets up the Dell (Windows) so you can build and test the system on either laptop.

## How it works, in one picture

```
   Mac  ──push──▶  GitHub (the shared copy)  ◀──push──  Dell
   Mac  ◀──pull──                            ──pull──▶  Dell

   Both laptops ──▶ the same online database (Supabase)
```

- **GitHub** holds the site's files. Each laptop downloads the latest (**pull**) before you start and uploads its changes (**push**) when you finish.
- **The database is online and shared.** A test booking made on the Dell appears on the Mac too.
- **The secret settings file (`.env.local`) is never on GitHub.** You copy it by USB stick.

---

## Part A: set up the Dell (once, about 30 minutes)

### A1. Install Node.js (runs the site)
1. On the Dell, open **nodejs.org**.
2. Click the big **LTS** download button.
3. Open the downloaded file and click **Next** on every screen (keep the ticked defaults), then **Install** and **Finish**.

### A2. Install Git (talks to GitHub)
1. Open **git-scm.com** and click **Download for Windows**.
2. Open the downloaded file and click **Next** on every screen (keep the defaults), then **Install** and **Finish**.
3. **Restart the Dell.**

### A3. Download the site from GitHub
1. Click **Start**, type **PowerShell** and open **Windows PowerShell**.
2. Type this and press **Enter**:
   ```
   cd $HOME\Documents
   ```
3. Then this and press **Enter**:
   ```
   git clone https://github.com/Danindudilmina/cameraforyou.git
   ```
   The site is private, so a GitHub window opens. Click **Sign in with your browser** and sign in to GitHub there. Never type your GitHub password into a chat.
4. Then these, one at a time. The second takes a few minutes:
   ```
   cd cameraforyou
   ```
   ```
   npm install
   ```

### A4. Tell Git who you are (once)
Use the same name and email as on the Mac. This only labels your saved changes.
```
git config --global user.name "Your name"
```
```
git config --global user.email "the email you use on GitHub"
```

### A5. Copy the secret settings file by USB stick
1. **On the Mac:** open Finder → the **Cameraforyou system** folder. Press **Cmd + Shift + .** (full stop) to show hidden files. You'll now see **.env.local**.
2. Copy **.env.local** to a USB stick.
3. **On the Dell:** open File Explorer → **Documents** → **cameraforyou** and paste **.env.local** there.
4. **Check the name.** In File Explorer click **View** → **Show** → tick **File name extensions**. The file must be called exactly `.env.local`. If it says `.env.local.txt`, right-click → **Rename** → remove `.txt`.
5. **Delete the file from the USB stick.** It holds the keys to your database.

Never email, upload or paste this file into any chat.

### A6. Install Claude on the Dell
1. Open **claude.ai/download** and install the Claude desktop app for Windows.
2. Sign in with your own account.
3. Open the **Code** tab and choose the folder **Documents\cameraforyou**.

Claude on the Dell reads the project rules in `CLAUDE.md`, including your decisions. It doesn't have the Mac's private notes, so it knows only what's written in the project.

### A7. First start
In PowerShell (in the cameraforyou folder):
```
npm run dev:wifi
```
- If Windows asks about the firewall, tick **Private networks** and click **Allow**.
- It prints an address like `http://192.168.8.xxx:3000` (on some Wi-Fi it starts with `172.16.` or `10.` instead). Open it on your phone (same Wi-Fi). The admin is that address plus `/admin`.
- To stop the site: click in PowerShell and press **Ctrl + C**.

---

## Part B: every working session (either laptop)

### B1. Before you start: pull
- **With Claude:** say *"pull the latest from GitHub"*.
- **Or yourself,** in the project folder:
  ```
  git pull
  ```
  If it says new packages were added, also run `npm install`.

### B2. Work as usual
Ask Claude for changes. Claude saves (**commits**) and uploads (**pushes**) each finished change.

### B3. Before you close the laptop: check it's pushed
Ask Claude: *"is everything pushed?"*. Or type:
```
git status
```
"nothing to commit, working tree clean" plus "up to date with 'origin/main'" means everything is safe on GitHub.

### B4. Switching laptops
1. On the laptop you're leaving: make sure B3 says everything is pushed. Stop the site (**Ctrl + C**).
2. On the other laptop: do B1 (pull), then start the site (B5).

### B5. Start the site and open it in Chrome
The site only works while its window is open. A site that Claude starts in its own browser panel stops when the Claude app closes or restarts. For a site that keeps running, start it yourself:

These steps are for the Dell. On the Mac, use Terminal and the **Cameraforyou system** folder instead.

1. Click **Start**, type **PowerShell** and open **Windows PowerShell**.
2. Type these, one at a time, pressing **Enter** after each:
   ```
   cd "C:\Users\Danindu.d\Documents\cameraforyou"
   ```
   ```
   npm run dev
   ```
3. Wait until it says **Ready**. Leave this window open. You can minimise it.
4. In Chrome, type **localhost:3000** in the address bar and press **Enter**. The admin is **localhost:3000/admin**.
   The very first page can take up to a minute to appear. After that, pages open much faster.

**To stop the site:** click in that window and press **Ctrl + C**, or just close the window.

You can also ask Claude: *"start the site in its own window and open it in Chrome"*.

**Testing on your phone:** use `npm run dev:wifi` instead of `npm run dev` (see A7). It prints the laptop's Wi-Fi address. That address **changes whenever the laptop joins a different Wi-Fi** (home, shop, phone hotspot), so always use the one it prints today. Never reuse an old one from a bookmark or browser history.

---

## Rules that keep the two laptops in step

| Do | Don't |
|---|---|
| Pull before you start, push when you finish | Work on both laptops at the same time |
| Run the site on one laptop at a time | Run database changes (`npm run backup`, `npm run db:push`) on the Dell. Those stay on the Mac |
| Copy `.env.local` again by USB stick when a key changes | Send `.env.local` by email, WhatsApp, Google Drive or chat |
| Keep the GitHub repository private | Make the repository public |

---

## If something goes wrong

| What you see | What to do |
|---|---|
| `git pull` says **"Your local changes would be overwritten"** | You changed something on this laptop without pushing. Ask Claude: *"save my local changes and pull"*. |
| `git pull` says **"CONFLICT"** | Both laptops changed the same file. Don't fix it by hand: ask Claude *"there is a merge conflict, please fix it"*. |
| The site starts but the page shows **errors about Supabase or keys** | `.env.local` is missing or misnamed. Repeat step A5. |
| **"npm is not recognised"** | Node.js isn't installed, or the Dell wasn't restarted. Repeat A1 and restart. |
| **"Port 3000 is in use"** / "already running" | The site is already running in another PowerShell window. Use that one, or close it first. |
| Chrome says **"This site can't be reached"** or **ERR_CONNECTION_TIMED_OUT** | The site isn't running (its window was closed, or the Claude app restarted), or you used an old Wi-Fi address like `192.168.8.xxx`. Start it again (B5) and open **localhost:3000**. |
| Your phone can't open the address | Same Wi-Fi on both? Did you allow the firewall in A7? Try again after restarting `npm run dev:wifi`. |

For anything else, send Claude a screenshot.
