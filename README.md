# ALMO

> Suivi de chantier · Levée de réserves
> **Until it's done.**

![ALMO Banner](icons/social-preview.png)

ALMO est une application web mobile (PWA) pour les maîtres d'œuvre et maîtres d'ouvrage. Elle permet de gérer plusieurs projets de chantier, de lever les réserves photo à l'appui, de planifier les points de contrôle, d'archiver les plans, et de générer un compte rendu PDF prêt à envoyer par mail.

---

## ✨ Fonctionnalités

- 📁 **Projets** illimités avec couleur, icône, statut, client, adresse
- 🖼️ **Photo de couverture** personnalisée pour chaque projet (remplace la couleur unie)
- 📊 **Avancement** : pourcentage + commentaire général
- ⚠️ **Réserves** : localisation, lot, description, priorité, photo, levée en un tap
- 📸 **Photos** : galerie projet avec légendes
- 📐 **Plans** : import d'images et PDF (plan masse, coupe, façade, exécution…)
- 🗓️ **Points de contrôle** : planning, responsable, case à cocher
- 📄 **Compte rendu PDF** dans l'identité ALMO, prêt à envoyer par mail (intègre la photo de couverture)
- 💾 Stockage **100 % local** (localStorage) — vos données restent sur votre appareil
- 📶 Fonctionne **hors-ligne** après le premier chargement
- 📱 **Installable** sur iOS et Android comme une vraie app, avec icône jaune ALMO sur l'écran d'accueil

---

## 🚀 Déployer en 5 minutes (GitHub Pages)

### 1. Créer le dépôt sur GitHub

1. Allez sur [github.com/new](https://github.com/new)
2. Nommez le dépôt `almo` (ou ce que vous voulez)
3. Cochez **Public**, puis créez le dépôt

### 2. Pousser le code

```bash
# Dans le dossier du projet
git init
git add .
git commit -m "Initial commit · ALMO"
git branch -M main
git remote add origin https://github.com/VOTRE_USER/almo.git
git push -u origin main
```

### 3. Activer GitHub Pages

1. Dans votre dépôt → **Settings** → **Pages**
2. Source : **Deploy from a branch**
3. Branch : **main** · Folder : **/ (root)** · **Save**
4. Attendez 1-2 minutes

Votre app est en ligne à : **`https://VOTRE_USER.github.io/almo/`**

---

## 📱 Installer ALMO sur votre smartphone

### iPhone / iPad (Safari)

1. Ouvrez `https://VOTRE_USER.github.io/almo/` dans **Safari**
2. Appuyez sur le bouton de partage **⎙** en bas de l'écran
3. Faites défiler et choisissez **« Sur l'écran d'accueil »**
4. Confirmez avec **Ajouter**

L'icône jaune ALMO apparaît sur votre écran d'accueil, lance l'app en plein écran sans barre Safari.

### Android (Chrome / Edge / Brave)

1. Ouvrez le lien dans **Chrome**
2. Menu **⋮** en haut à droite → **« Ajouter à l'écran d'accueil »** (ou **« Installer l'application »**)
3. Confirmez avec **Installer**

L'app s'installe comme une vraie application Android, accessible depuis le tiroir d'apps.

> 💡 **Astuce** : une fois installée, ALMO fonctionne **hors-ligne**. Vous pouvez l'utiliser sans connexion sur le chantier ; les données se synchronisent localement.

---

## 🛠️ Lancer en local (test rapide)

ALMO est 100 % statique (HTML/CSS/JS). Pour le tester sur votre machine, lancez un petit serveur :

```bash
# Avec Python
python3 -m http.server 8080

# Avec Node
npx serve

# Avec PHP
php -S localhost:8080
```

Puis ouvrez `http://localhost:8080` dans votre navigateur.

> ⚠️ **Important** : le service worker (mode hors-ligne) ne fonctionne **pas** en ouvrant `index.html` directement (file://). Il faut passer par un serveur HTTP local ou GitHub Pages.

---

## 📂 Structure du projet

```
almo/
├── index.html          # Markup principal
├── style.css           # Styles (identité Attido-inspired)
├── app.js              # Logique de l'application
├── manifest.json       # Manifest PWA (icônes, couleurs, install)
├── sw.js               # Service worker (cache offline)
├── icons/
│   ├── icon-192.png            # Icône PWA standard
│   ├── icon-512.png
│   ├── icon-maskable-192.png   # Icône avec safe-zone (Android adaptive)
│   ├── icon-maskable-512.png
│   ├── apple-touch-icon.png    # iOS
│   ├── favicon-{16,32,48}.png  # Favicons
│   ├── social-preview.png      # Open Graph (640×320)
│   └── generate_icons.py       # Script Python de regen
├── LICENSE
└── README.md
```

---

## 🎨 Identité de marque

ALMO s'inspire du branding finlandais **Attido** (Bond agency).

| | |
|---|---|
| **Jaune signature** | `#FFD60A` |
| **Noir profond** | `#0A0A0A` |
| **Typographie** | Helvetica Neue Black, sans-serif condensé |
| **Style** | Brutaliste, éditorial, angles vifs (zéro border-radius) |
| **Slogan** | « Until it's done. » / « Suivi de chantier · Zéro réserve. » |

---

## 🔄 Régénérer les icônes

Si vous voulez modifier le logo :

```bash
cd icons
python3 generate_icons.py
```

Requiert `Pillow` : `pip install Pillow`

---

## 🔒 Confidentialité

- **Aucune donnée n'est envoyée à un serveur.** Tout reste dans le `localStorage` du navigateur.
- **Aucun tracking, aucune analytics.**
- Les photos sont stockées en base64 dans le navigateur (attention à la taille pour les très gros projets — limite ~5–10 Mo selon le navigateur).

### Sauvegarder vos données

Le `localStorage` est lié au navigateur. Pour transférer vos projets entre appareils, vous pouvez (manuellement, pour l'instant) :

```js
// Export (console navigateur)
copy(localStorage.getItem('almo_v4'))

// Import (console navigateur)
localStorage.setItem('almo_v4', '<contenu copié>')
location.reload()
```

> 🚧 Une fonction d'import/export JSON est prévue dans une future version.

---

## 📋 Roadmap

- [ ] Import / Export JSON pour synchroniser entre appareils
- [ ] Logo personnalisable (cabinet d'archi / maîtrise d'œuvre) dans le PDF
- [ ] Tri / filtre des réserves par lot ou priorité
- [ ] Signature numérique dans le compte rendu
- [ ] Mode sombre / clair (actuellement sombre uniquement)
- [ ] Partage projet via QR code

---

## 📄 Licence

MIT — voir [LICENSE](LICENSE)

Vous êtes libre d'utiliser, modifier, déployer ALMO pour vos propres chantiers et clients.

---

<div align="center">

**ALMO™** · EST. 2026

*Until it's done.*

</div>
