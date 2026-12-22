# Kahveciniz

Tarayıcıda oynanan, 2D, çok oyunculu (4 haneli oda kodu ile) kafe yönetim oyunu.

- **Monorepo:** `packages/shared` (JSON oyun verileri & protokol), `packages/server` (Node.js + Colyseus otoriter sunucu), `packages/client` (Phaser 3 + Vite).

---

## Yerel Geliştirme

```bash
npm install
npm run dev
```

- İstemci: `http://localhost:5173`
- Sunucu: `http://localhost:2567` (Sağlık kontrolü: `GET http://localhost:2567/health`)

### Tek Komutla Derleme (Build)

```bash
# Tüm paketler (shared + server + client)
npm run build

# Yalnızca shared + istemci (packages/client/dist)
npm run build:client

# Yalnızca shared + sunucu (packages/server/dist)
npm run build:server
```

---

## Ortam Değişkenleri

Örnek dosyalar repoda hazırdır:
- `packages/client/.env.example` → `VITE_SERVER_URL` (`ws://localhost:2567` veya üretimde `wss://...`), opsiyonel `VITE_BASE_PATH`
- `packages/server/.env.example` → `PORT`, `ALLOWED_ORIGINS`, `SAVE_DIR`, `MAX_CLIENTS_PER_ROOM`

Gerçek `.env` dosyaları `.gitignore` ile hariç tutulur; repoya gönderilmez.

---

## 1. Sunucuyu Yayınlama (Render / Railway)

### Render
1. Render'da **New → Web Service** seçin ve GitHub reponuzu bağlayın.
2. Ayarları aşağıdaki gibi doldurun:
   - **Root Directory:** *(boş bırakın — monorepo kökü)*
   - **Build Command:** `npm install && npm run build:server`
   - **Start Command:** `npm run start:server`
   - **Health Check Path:** `/health`
3. **Environment Variables** bölümüne ekleyin:
   - `ALLOWED_ORIGINS`: İstemcinizin yayın adresi (ör. `https://kahveciniz.netlify.app` veya birden fazlaysa virgülle ayırarak)
   - `SAVE_DIR`: Kayıt klasörü (ör. `/var/data/saves` — kalıcı disk bağlıysa; verilmezse `./saves`)
   - `MAX_CLIENTS_PER_ROOM`: `4`
   - *(Not: `PORT` değişkenini Render otomatik atar.)*
4. Yayınlandıktan sonra `https://<render-adiniz>.onrender.com/health` adresinden `{"ok":true,"status":"ok","game":"kahveciniz"}` yanıtını doğrulayın. İstemcide kullanacağınız WebSocket adresi `wss://<render-adiniz>.onrender.com` olacaktır.

> **⚠️ UYARI (Render Ücretsiz Plan ve Kayıt Dosyası):**
> `SaveSystem`, oyun kaydını `<SAVE_DIR>/default_cafe.json` (varsayılan: `saves/default_cafe.json`) dosyasına yazar. **Render'ın ücretsiz (Free) planında disk kalıcı (persistent) değildir**; sunucu uyuyup uyandığında veya yeniden dağıtıldığında `saves/` klasöründeki kayıtlar silinir. Kalıcı kayıt için Render'da ücretli Persistent Disk bağlayıp `SAVE_DIR` değerini disk bağlama yoluna (örn. `/var/data/saves`) ayarlayın veya Railway Volume kullanın.

### Railway
1. Railway'de **New Project → Deploy from GitHub repo** seçin.
2. Servis ayarlarında:
   - **Build Command:** `npm install && npm run build:server`
   - **Start Command:** `npm run start:server`
   - **Healthcheck Path:** `/health`
3. **Variables** sekmesine `ALLOWED_ORIGINS`, `SAVE_DIR` (Volume kullanıyorsanız örn. `/data/saves`) ve `MAX_CLIENTS_PER_ROOM=4` ekleyin.
4. **Settings → Networking → Generate Domain** ile HTTPS/WSS alan adı oluşturun (`wss://<railway-domain>`).

---

## 2. İstemciyi Yayınlama (Netlify / Cloudflare Pages / GitHub Pages)

Önce sunucunuzu yayınlayıp `wss://...` adresini alın.

### Netlify
1. **Add new site → Import an existing project** ile reponuzu seçin.
2. Ayarlar:
   - **Build command:** `npm run build:client`
   - **Publish directory:** `packages/client/dist`
3. **Environment variables:**
   - `VITE_SERVER_URL` = `wss://<sunucu-adresiniz>`
4. Yayınlandıktan sonra oluşan `https://<site>.netlify.app` adresini sunucudaki `ALLOWED_ORIGINS` değişkenine ekleyin.

### Cloudflare Pages
1. **Workers & Pages → Create → Pages → Connect to Git** ile reponuzu seçin.
2. Ayarlar:
   - **Build command:** `npm run build:client`
   - **Build output directory:** `packages/client/dist`
3. **Environment variables:**
   - `VITE_SERVER_URL` = `wss://<sunucu-adresiniz>`
4. Oluşan `https://<proje>.pages.dev` adresini sunucudaki `ALLOWED_ORIGINS` değişkenine ekleyin.

### GitHub Pages (Otomatik Workflow Hazır)
Repoda `.github/workflows/deploy-pages.yml` dosyası hazırdır ve `VITE_BASE_PATH` değerini otomatik olarak `/<repo-adi>/` şeklinde ayarlar.

1. GitHub reponuzda **Settings → Pages → Source** bölümünü **GitHub Actions** yapın.
2. **Settings → Secrets and variables → Actions → Variables** bölümüne yeni bir repository variable ekleyin:
   - Name: `VITE_SERVER_URL`
   - Value: `wss://<sunucu-adresiniz>`
3. `main` dalına push yaptığınızda (veya **Actions → Deploy Client to GitHub Pages → Run workflow** dediğinizde) istemci otomatik derlenip `https://<kullanici-adi>.github.io/<repo-adi>/` adresinde yayınlanır.
4. Sunucudaki `ALLOWED_ORIGINS` değişkenine `https://<kullanici-adi>.github.io` adresini ekleyin.

