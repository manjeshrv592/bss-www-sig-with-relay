# BSS Signature — Azure Setup Guide

This guide walks through configuring Microsoft Azure for the BSS Signature app. Follow these steps for each new client/tenant.

---

## 🌐 Test Environment (v2 Relay Development)

**Test Domain:** `sigtest.website` (GoDaddy)

| Resource | URL |
|----------|-----|
| Next.js App | `https://app.sigtest.website` |
| Relay Server | `relay.sigtest.website` (port 25) |
| Test Mailboxes | `*@sigtest.website` (Microsoft 365) |

> ⚠️ This is a **separate tenant** from production to avoid breaking the existing add-in.

---

## 0. Microsoft 365 Trial Account Setup (New Tenant)

> Complete this section FIRST before proceeding to App Registration.

### 0.1 Create Microsoft 365 Business Trial

1. Go to [Microsoft 365 Business Premium Trial](https://www.microsoft.com/en-us/microsoft-365/business/microsoft-365-business-premium?activetab=pivot:overviewtab)
   - Or: https://www.microsoft.com/en-us/microsoft-365/enterprise/office-365-e3 (E3 trial)
   - Or: https://signup.microsoft.com/get-started/signup?products=CFQ7TTC0LH18:0001 (direct E3)

2. Click **Try free for 1 month** (or "Start free trial")

3. Create a NEW account:
   - Enter a new email (can be personal email for verification)
   - Create a new organization name (e.g., `BSS Sig Test`)
   - Choose a tenant domain: `bsssigtest.onmicrosoft.com` (or similar)
   - Create admin username: `admin@bsssigtest.onmicrosoft.com`
   - Set a strong password

4. Complete phone verification

5. **Note down these credentials:**
   ```
   Tenant Domain: bsssigtest.onmicrosoft.com
   Admin Email: admin@bsssigtest.onmicrosoft.com
   Admin Password: <your-password>
   ```

### 0.2 Add Custom Domain (sigtest.website)

1. Go to [Microsoft 365 Admin Center](https://admin.microsoft.com)
2. Navigate to **Settings** → **Domains** → **Add domain**
3. Enter: `sigtest.website`
4. Click **Use this domain**

#### Verify Domain Ownership

Microsoft will ask you to add a TXT record to prove ownership:

1. Go to [GoDaddy DNS Management](https://dcc.godaddy.com/) for `sigtest.website`
2. Add TXT record:
   | Type | Name | Value | TTL |
   |------|------|-------|-----|
   | TXT | `@` | `MS=msXXXXXXXX` (Microsoft provides this) | 1 hour |

3. Wait 5-15 minutes for DNS propagation
4. Click **Verify** in Microsoft Admin Center

### 0.3 Configure DNS Records for Email

After verification, Microsoft will show required DNS records. Add these in GoDaddy:

#### MX Record (Email Routing)
| Type | Name | Priority | Value | TTL |
|------|------|----------|-------|-----|
| MX | `@` | 0 | `sigtest-website.mail.protection.outlook.com` | 1 hour |

> ⚠️ The exact MX value will be shown by Microsoft — copy it exactly.

#### Autodiscover (Email Client Config)
| Type | Name | Value | TTL |
|------|------|-------|-----|
| CNAME | `autodiscover` | `autodiscover.outlook.com` | 1 hour |

#### SPF Record (Email Authentication)
| Type | Name | Value | TTL |
|------|------|-------|-----|
| TXT | `@` | `v=spf1 include:spf.protection.outlook.com -all` | 1 hour |

#### DKIM (Microsoft handles this automatically via CNAME)
| Type | Name | Value | TTL |
|------|------|-------|-----|
| CNAME | `selector1._domainkey` | `selector1-sigtest-website._domainkey.bsssigtest.onmicrosoft.com` | 1 hour |
| CNAME | `selector2._domainkey` | `selector2-sigtest-website._domainkey.bsssigtest.onmicrosoft.com` | 1 hour |

> ⚠️ The exact CNAME values will be shown by Microsoft — copy them exactly.

#### DMARC (Optional but recommended)
| Type | Name | Value | TTL |
|------|------|-------|-----|
| TXT | `_dmarc` | `v=DMARC1; p=quarantine; rua=mailto:admin@sigtest.website` | 1 hour |

### 0.4 Complete Domain Setup

1. After adding all DNS records, click **Continue** in Microsoft Admin Center
2. Wait for Microsoft to verify all records (can take up to 48 hours, usually 15-30 min)
3. When prompted, select:
   - ✅ **Set as default domain** (optional, but convenient)
   - ✅ **Exchange Online** (required for email)

### 0.5 Create Test Users

1. Go to **Microsoft 365 Admin Center** → **Users** → **Active users**
2. Click **Add a user**
3. Create test users:

| Display Name | Username | License |
|--------------|----------|---------|
| Test User 1 | `testuser1@sigtest.website` | Microsoft 365 Business Premium |
| Test User 2 | `testuser2@sigtest.website` | Microsoft 365 Business Premium |
| Admin | `admin@sigtest.website` | Microsoft 365 Business Premium |

4. Assign licenses to each user
5. Set passwords (or let users set on first login)

### 0.6 Verify Email Works

1. Log in to [Outlook Web](https://outlook.office.com) as `testuser1@sigtest.website`
2. Send a test email to an external address (e.g., your personal Gmail)
3. Verify email is received
4. Reply to verify inbound works

### 0.7 DNS Records for Relay Server (Add Later)

These will be added when Kamatera server is provisioned:

| Type | Name | Value | TTL |
|------|------|-------|-----|
| A | `relay` | `<KAMATERA_IP>` | 1 hour |
| A | `app` | `<KAMATERA_IP>` | 1 hour |

---

## 0.8 Summary Checklist (New Tenant)

- [ ] Microsoft 365 trial account created
- [ ] Tenant domain noted: `______.onmicrosoft.com`
- [ ] Admin credentials saved securely
- [ ] Custom domain `sigtest.website` added
- [ ] Domain ownership verified (TXT record)
- [ ] MX record configured
- [ ] Autodiscover CNAME configured
- [ ] SPF record configured
- [ ] DKIM CNAMEs configured
- [ ] Test users created with licenses
- [ ] Email sending/receiving verified

---

## 1. App Registration

1. Go to [Azure Portal](https://portal.azure.com) → **Microsoft Entra ID** → **App registrations**
   > ⚠️ Make sure you're logged into the NEW trial tenant, not your existing production tenant!
2. Click **+ New registration**
3. Fill in:
   - **Name**: `BSS Signature Test`
   - **Supported account types**: Accounts in this organizational directory only (Single tenant)
   - **Redirect URI**: Web → `https://app.sigtest.website/api/auth/callback/microsoft-entra-id`

4. Click **Register**
5. Note down:
   - **Application (client) ID** → used as `AZURE_AD_CLIENT_ID`
   - **Directory (tenant) ID** → used as `AZURE_AD_TENANT_ID`

```
# Example (replace with actual values)
AZURE_AD_CLIENT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
AZURE_AD_TENANT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
```

---

## 2. Client Secret

1. Go to **Certificates & secrets** → **Client secrets**
2. Click **+ New client secret**
3. Set a description (e.g. `bss-sig-secret`) and expiry
4. Click **Add**
5. **Copy the Value immediately** — it won't be shown again
6. This is your `AZURE_AD_CLIENT_SECRET`

---

## 3. Authentication — Redirect URIs

Go to **Authentication** → **Web** → **Redirect URIs**

Add these URIs for the test environment:

```
http://localhost:3000/api/auth/callback/microsoft-entra-id
https://app.sigtest.website/api/auth/callback/microsoft-entra-id
```

Under **Implicit grant and hybrid flows**:
- ✅ ID tokens
- ❌ Access tokens

---

## 4. API Permissions

Go to **API permissions** → **+ Add a permission** → **Microsoft Graph**

### Delegated Permissions

| Permission | Purpose |
|---|---|
| `openid` | Required for login (OpenID Connect) |
| `profile` | Get user name/info during login |

### Application Permissions

| Permission | Purpose |
|---|---|
| `User.Read.All` | Sync all users from the organization |
| `Group.Read.All` | Sync all groups from the organization |
| `GroupMember.Read.All` | Read group memberships for assignment rules |

### Grant Admin Consent

After adding all permissions, click **"Grant admin consent for [Organization]"**.

> ⚠️ Application permissions will NOT work without admin consent.

### Permissions to Remove (if present)

Remove any previously added delegated versions of:
- `User.Read.All` (delegated)
- `Group.Read.All` (delegated)
- `GroupMember.Read.All` (delegated)
- `email`
- `offline_access`

---

## 5. Expose an API

Go to **Expose an API**

### Application ID URI

You need **two** Application ID URIs — one per deployment domain. Click **Add a scope** to configure:

```
api://<YOUR_DOMAIN>/<APPLICATION_CLIENT_ID>
```

Examples:
- Test: `api://app.sigtest.website/<CLIENT_ID>`
- Local: `api://localhost/<CLIENT_ID>` (for local development with ngrok, optional)

> ⚠️ The URI must match the `<Resource>` value in the manifest file exactly.

### Add a Scope

Click **+ Add a scope** and fill in:

| Field | Value |
|---|---|
| Scope name | `access_as_user` |
| Who can consent | Admins and users |
| Admin consent display name | `Access BSS Signature as user` |
| Admin consent description | `Allow Office to call BSS Signature API on behalf of the signed-in user` |
| User consent display name | `Access BSS Signature` |
| User consent description | `Allow Office to access your email signature on your behalf` |
| State | Enabled |

### Authorized Client Applications

Scroll down to **Authorized client applications** → **+ Add a client application**

For each Client ID below, check the `access_as_user` scope and click **Add application**:

| Client ID | Application |
|---|---|
| `ea5a67f6-b6f3-4338-b240-c655ddc3cc8e` | Microsoft 365 desktop/mobile |
| `d3590ed6-52b3-4102-aeff-aad2292ab01c` | Microsoft Office desktop |
| `57fb890c-0dab-4253-a5e0-7188c88b2bb4` | Office on the web |
| `08e18876-6177-487e-b8b5-cf950c1e598c` | Office on the web (alternate) |
| `bc59ab01-8403-45c6-8796-ac3ef710b3e3` | Outlook on the web |
| `93d53678-613d-4013-afc1-62e9e444a0a5` | Office on the web (another) |

> These are Microsoft's fixed client IDs — same for every tenant.

---

## 6. Token Configuration (Recommended)

Go to **Token configuration** → **+ Add optional claim** → **ID token**

Select:
- ✅ `email`
- ✅ `preferred_username`

This ensures the login flow reliably gets the user's email.

---

## 7. Environment Variables

Create a `.env` file on the server with these values:

```env
# Azure AD (from steps 1 & 2)
AZURE_AD_CLIENT_ID=<Application (client) ID from step 1>
AZURE_AD_TENANT_ID=<Directory (tenant) ID from step 1>
AZURE_AD_CLIENT_SECRET=<Client secret value from step 2>

# Must match <Resource> in manifest AND Application ID URI in Azure exactly
# Format: api://<YOUR_DOMAIN>/<AZURE_AD_CLIENT_ID>
AZURE_AD_APP_URI=api://<YOUR_DOMAIN>/<AZURE_AD_CLIENT_ID>

# Auth
AUTH_SECRET=<random 32+ character string - generate with: openssl rand -base64 32>
AUTH_URL=https://<YOUR_DOMAIN>

# Admin access
ADMIN_EMAILS=admin1@company.com,admin2@company.com

# Database
DATABASE_URL=postgresql://<user>:<password>@<host>:5432/<database>
```

### Example for sigtest.website

```env
# Azure AD
AZURE_AD_CLIENT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
AZURE_AD_TENANT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
AZURE_AD_CLIENT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# App URI (must match Azure + manifest)
AZURE_AD_APP_URI=api://app.sigtest.website/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx

# Auth
AUTH_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
AUTH_URL=https://app.sigtest.website

# Admin access (use your test tenant emails)
ADMIN_EMAILS=admin@sigtest.website,testuser1@sigtest.website

# Database
DATABASE_URL=postgresql://postgres:password@localhost:5432/bss_sig_test

# v2 Relay (add when relay server is ready)
RELAY_API_SECRET=<generate: openssl rand -base64 32>
RELAY_ENABLED=true
```

---

## 7a. Running on Standard Port 443 (No `:8123`)

If your app is served via Nginx on standard HTTPS port **443** (recommended for production / Outlook Add-in compatibility), your URLs have **no port number** in them. This changes a few values:

### App URI (Azure → Expose an API)

```
# With port 8123 (old)
api://blackstone.simtechitsolutions.in/80c4e4bb-8b7f-4a99-8364-ee587b08670d

# With standard port 443 (no port in URL — same value, port is implicit)
api://blackstone.simtechitsolutions.in/80c4e4bb-8b7f-4a99-8364-ee587b08670d
```

> ✅ The App URI does **not** change — it never included the port. No Azure update needed for this field.

### Redirect URI (Azure → Authentication)

```
# With port 8123
https://blackstone.simtechitsolutions.in:8123/api/auth/callback/microsoft-entra-id

# With standard port 443
https://blackstone.simtechitsolutions.in/api/auth/callback/microsoft-entra-id
```

> ⚠️ Add the no-port URI in Azure → Authentication → Redirect URIs.

### Environment Variables on the Server

```env
# With port 8123
AUTH_URL=https://blackstone.simtechitsolutions.in:8123
AZURE_AD_APP_URI=api://blackstone.simtechitsolutions.in/80c4e4bb-8b7f-4a99-8364-ee587b08670d

# With standard port 443 (Nginx proxy)
AUTH_URL=https://blackstone.simtechitsolutions.in         # no port!
AZURE_AD_APP_URI=api://blackstone.simtechitsolutions.in/80c4e4bb-8b7f-4a99-8364-ee587b08670d  # unchanged
```

> The `AZURE_AD_APP_URI` stays the same. Only `AUTH_URL` loses the port.

### Nginx Requirement

Your Next.js app still runs on port `8123` internally. Nginx sits in front and handles port `443`:

```nginx
server {
    listen 443 ssl;
    server_name blackstone.simtechitsolutions.in;

    ssl_certificate     /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    location /bss-sig/ {
        proxy_pass         http://localhost:8123/bss-sig/;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Forwarded-Host  $http_host;
        proxy_set_header   X-Forwarded-Proto https;
        proxy_set_header   X-Forwarded-Port  443;
    }
}
```

## 8. Deploy the Outlook Add-in Manifest

1. Host the app and verify these URLs are accessible:
   - `https://<YOUR_DOMAIN>/commands.html`
   - `https://<YOUR_DOMAIN>/taskpane.html`
   - `https://<YOUR_DOMAIN>/icon-80.png`
2. The manifest files are pre-configured per environment:
   - `public/local/manifest.xml` → `http://localhost:3000`
   - `public/staging/manifest.xml` → `https://bss-www-sig.vercel.app`
   - `public/production/manifest.xml` → `https://blackstone.simtechitsolutions.in:8123` *(non-standard port — may fail MS validation)*
   - `public/production/443/manifest.xml` → `https://blackstone.simtechitsolutions.in` *(standard port 443 via Nginx — use this for Admin Center upload)*
   - **`public/test/manifest.xml`** → `https://app.sigtest.website` *(create this for v2 testing)*
   - Each manifest has a **unique `<Id>`** (add-in GUID) — do not change these
   - If using a new tenant, update `<WebApplicationInfo><Id>` with the new `AZURE_AD_CLIENT_ID` and `<Resource>` with the new `AZURE_AD_APP_URI`

### For sigtest.website Test Tenant

1. Create `public/test/manifest.xml` with:
   - All URLs pointing to `https://app.sigtest.website`
   - `<WebApplicationInfo><Id>` = your new `AZURE_AD_CLIENT_ID`
   - `<Resource>` = `api://app.sigtest.website/<AZURE_AD_CLIENT_ID>`

2. Go to [Microsoft 365 Admin Center](https://admin.microsoft.com) (logged into test tenant)
3. Navigate to **Settings** → **Integrated Apps**
4. Click **Upload custom apps** → **Office Add-in**
5. Upload `public/test/manifest.xml`
6. Assign to all test users

### First-time User Flow

SSO consent must be granted once per user account:
1. User opens Outlook → compose a new email
2. Click **"Sign In"** button in the BSS Signature group → taskpane opens → consent granted
3. After consent, **"Insert Signature"** works silently without prompting
4. **Auto-insert** on new compose also works silently after consent

### Testing / Sideloading (no 4-hour wait)

To test without waiting for Admin Center propagation:
1. Go to `https://aka.ms/olksideload` (or `https://outlook.office.com/mail/options/general/manageAddIns`)
2. Scroll to **Custom add-ins** → **+ Add from file**
3. Upload the manifest XML — takes effect immediately for your account only

---

## Summary Checklist

### For sigtest.website Test Tenant (v2 Development)

**Microsoft 365 Setup (Section 0)**
- [ ] Microsoft 365 trial account created
- [ ] Tenant domain: `______.onmicrosoft.com`
- [ ] Custom domain `sigtest.website` added and verified
- [ ] MX, SPF, DKIM, Autodiscover DNS records configured
- [ ] Test users created: `admin@sigtest.website`, `testuser1@sigtest.website`, etc.
- [ ] Email sending/receiving verified

**Azure App Registration (Sections 1-6)**
- [ ] App registered in Azure (in test tenant!)
- [ ] Client secret created and saved
- [ ] Redirect URIs: `https://app.sigtest.website/api/auth/callback/microsoft-entra-id`
- [ ] Delegated permissions: `openid`, `profile`
- [ ] Application permissions: `User.Read.All`, `Group.Read.All`, `GroupMember.Read.All`
- [ ] Admin consent granted
- [ ] API exposed: `api://app.sigtest.website/<client-id>`
- [ ] 6 Office client applications authorized for `access_as_user` scope
- [ ] Optional claims (`email`, `preferred_username`) added

**Deployment (Sections 7-8)**
- [ ] `.env` configured with test tenant values
- [ ] `AZURE_AD_APP_URI` = `api://app.sigtest.website/<client-id>`
- [ ] `AUTH_URL` = `https://app.sigtest.website`
- [ ] `ADMIN_EMAILS` = `admin@sigtest.website`
- [ ] `public/test/manifest.xml` created with correct values
- [ ] Manifest uploaded to test tenant's Integrated Apps
- [ ] First-time users click "Sign In" to grant SSO consent

---

### General Checklist (Any Tenant)

- [ ] App registered in Azure
- [ ] Client secret created and saved
- [ ] Redirect URIs added for all environments
- [ ] Delegated permissions: `openid`, `profile`
- [ ] Application permissions: `User.Read.All`, `Group.Read.All`, `GroupMember.Read.All`
- [ ] Admin consent granted
- [ ] API exposed with `access_as_user` scope — URI format: `api://<domain>/<client-id>`
- [ ] 6 Office client applications authorized for `access_as_user` scope
- [ ] Optional claims (`email`, `preferred_username`) added
- [ ] `.env` configured on server (including `AUTH_URL`, `AZURE_AD_APP_URI`)
- [ ] `AZURE_AD_APP_URI` matches manifest `<Resource>` and Azure Application ID URI exactly
- [ ] nginx configured with `X-Forwarded-Host $http_host` and `X-Forwarded-Port`
- [ ] Manifest uploaded to Integrated Apps (use correct manifest per environment)
- [ ] First-time users click "Sign In" in Outlook to grant SSO consent
