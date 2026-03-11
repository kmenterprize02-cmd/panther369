# Panther369 - Hostinger Par Deploy Karne Ka Complete Guide

Namaste! Is guide mein main aapko step-by-step batunga ki kaise aap Panther369 betting platform ko Hostinger par deploy kar sakte hain.

## 📋 Requirements (Kya Chahiye)

1. **Hostinger Hosting Account** (VPS ya Shared Hosting)
2. **Domain Name** (jaise: panther369.com)
3. **MongoDB Database** (MongoDB Atlas free use kar sakte hain)
4. **Node.js Support** (Hostinger VPS mein available hai)

---

## 🚀 Step 1: Files Prepare Karna

### Sabse Pehle, Project Files Ko Zip Karna

```bash
# Windows mein:
# Panther369 folder ko right-click karo -> "Send to" -> "Compressed folder"

# Ya command line se:
cd /mnt/okcomputer/output
zip -r panther369.zip panther369/
```

---

## 🚀 Step 2: Hostinger Par VPS Setup Karna

### Option A: VPS Hosting (Recommended)

1. **Hostinger par login karo**
2. **VPS section mein jao**
3. **Ubuntu 20.04 ya 22.04 select karo**
4. **VPS ko setup karo**

### Option B: Shared Hosting (Business Plan)

Agar aap shared hosting use karte hain toh sirf frontend deploy hoga, backend alag se manage karna hoga.

---

## 🚀 Step 3: VPS Mein Node.js Setup Karna

### Terminal Open Karo (PuTTY ya Hostinger ka Terminal)

```bash
# 1. System update karo
sudo apt update && sudo apt upgrade -y

# 2. Node.js install karo (version 18 ya 20)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 3. Check karo ki Node.js install hua hai
node --version
npm --version

# 4. PM2 install karo (process manager ke liye)
sudo npm install -g pm2

# 5. Git install karo
sudo apt install git -y
```

---

## 🚀 Step 4: MongoDB Setup Karna

### Option 1: MongoDB Atlas (Free - Recommended)

1. **mongodb.com par jao**
2. **Free account banao**
3. **New cluster create karo**
4. **Database access mein user banao**
5. **Network access mein "Allow from anywhere" karo (0.0.0.0/0)**
6. **Connection string copy karo**

Connection string kuch aisa hoga:
```
mongodb+srv://username:password@cluster.mongodb.net/panther369?retryWrites=true&w=majority
```

### Option 2: VPS Mein MongoDB Install Karna

```bash
# MongoDB install karo
wget -qO - https://www.mongodb.org/static/pgp/server-6.0.asc | sudo apt-key add -
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu focal/mongodb-org/6.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-6.0.list
sudo apt update
sudo apt install -y mongodb-org

# MongoDB start karo
sudo systemctl start mongod
sudo systemctl enable mongod
```

---

## 🚀 Step 5: Project Upload Karna

### Method 1: Git Se (Best)

```bash
# VPS mein jao
cd /var/www

# Git clone karo (agar aapne GitHub pe push kiya hai)
git clone https://github.com/aapka-username/panther369.git

# Ya local se upload karo using SCP
# Windows mein WinSCP use karo
# Mac/Linux mein:
scp -r /local/path/panther369 root@aapka-server-ip:/var/www/
```

### Method 2: File Manager Se

1. **Hostinger ke File Manager mein jao**
2. **`/var/www/html` ya `/var/www` folder mein jao**
3. **"Upload" button click karo**
4. **panther369.zip file upload karo**
5. **Extract karo (right-click -> Extract)**

---

## 🚀 Step 6: Backend Setup Karna

```bash
# Backend folder mein jao
cd /var/www/panther369/backend

# Dependencies install karo
npm install

# .env file create karo
nano .env
```

### .env File Mein Yeh Daalo:

```env
# Server Configuration
PORT=5000
NODE_ENV=production

# MongoDB Database (Atlas ka connection string)
MONGODB_URI=mongodb+srv://aapka-username:aapka-password@cluster.mongodb.net/panther369?retryWrites=true&w=majority

# JWT Secret (kuch bhi random string)
JWT_SECRET=aapka-super-secret-key-yahaan-dalo-123456789
JWT_EXPIRE=7d

# RapidAPI - Sports Odds
RAPIDAPI_KEY=f21042fcdbmsh2a0985059da344dp13c4bajsndfe58e149b47
RAPIDAPI_HOST=odds-api1.p.rapidapi.com

# ZenRows - Web Scraping
ZENROWS_API_KEY=3f2de558968d9938c3722b256f48b14bf7a22b71

# Redis Configuration (optional - abhi skip kar sakte hain)
# REDIS_URL=redis://localhost:6379

# Frontend URL (aapka domain)
FRONTEND_URL=https://aapka-domain.com

# Admin Default Credentials
ADMIN_DEFAULT_USERNAME=superadmin
ADMIN_DEFAULT_PASSWORD=Panther369@Admin
```

**Save karne ke liye: Ctrl+O, then Enter, then Ctrl+X**

---

## 🚀 Step 7: Backend Start Karna

```bash
# Backend folder mein hona chahiye
cd /var/www/panther369/backend

# PM2 se start karo
pm2 start server.js --name "panther369-backend"

# PM2 ko auto-start enable karo
pm2 startup
pm2 save

# Check karo ki chal raha hai
pm2 status
pm2 logs panther369-backend
```

---

## 🚀 Step 8: Frontend Build Karna

```bash
# Frontend folder mein jao
cd /var/www/panther369/frontend

# Dependencies install karo
npm install

# .env file create karo
nano .env
```

### Frontend .env File:

```env
# Backend API URL
VITE_API_URL=https://aapka-domain.com:5000/api

# App Name
VITE_APP_NAME=Panther369

# App Version
VITE_APP_VERSION=1.0.0
```

**Build karo:**

```bash
# Production build
npm run build

# Build folder check karo
ls -la dist/
```

---

## 🚀 Step 9: Nginx Setup Karna (Web Server)

```bash
# Nginx install karo
sudo apt install nginx -y

# Nginx config create karo
sudo nano /etc/nginx/sites-available/panther369
```

### Nginx Configuration:

```nginx
server {
    listen 80;
    server_name aapka-domain.com www.aapka-domain.com;

    # Frontend - Static Files
    location / {
        root /var/www/panther369/frontend/dist;
        index index.html;
        try_files $uri $uri/ /index.html;
    }

    # Backend API - Proxy
    location /api {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # Security Headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
}
```

**Enable the site:**

```bash
# Symlink create karo
sudo ln -s /etc/nginx/sites-available/panther369 /etc/nginx/sites-enabled/

# Default site hatao (optional)
sudo rm /etc/nginx/sites-enabled/default

# Nginx test karo
sudo nginx -t

# Nginx restart karo
sudo systemctl restart nginx
```

---

## 🚀 Step 10: SSL Certificate (HTTPS) Setup Karna

```bash
# Certbot install karo
sudo apt install certbot python3-certbot-nginx -y

# SSL certificate generate karo
sudo certbot --nginx -d aapka-domain.com -d www.aapka-domain.com

# Auto-renewal check karo
sudo certbot renew --dry-run
```

---

## 🚀 Step 11: Firewall Setup (Security)

```bash
# UFW enable karo
sudo ufw enable

# Ports allow karo
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 80/tcp    # HTTP
sudo ufw allow 443/tcp   # HTTPS
sudo ufw allow 5000/tcp  # Backend API (optional - sirf internal)

# Status check karo
sudo ufw status
```

---

## 🚀 Step 12: Default Admin Create Karna

```bash
# MongoDB mein jao
mongosh "aapka-mongodb-uri"

# Ya MongoDB Compass use karo

# Admin user manually create karo:
```

**MongoDB Compass mein:**

1. **panther369 database select karo**
2. **users collection mein jao**
3. **Add Data -> Insert Document**

```json
{
  "username": "superadmin",
  "email": "admin@panther369.com",
  "password": "$2a$12$...",  // bcrypt hash
  "fullName": "Super Admin",
  "role": "superadmin",
  "status": "active",
  "wallet": {
    "balance": 0,
    "totalDeposited": 0,
    "totalWithdrawn": 0,
    "totalWagered": 0,
    "totalWon": 0
  },
  "createdAt": new Date()
}
```

**Password hash karne ke liye Node.js:**

```bash
node -e "const bcrypt=require('bcryptjs'); bcrypt.hash('Panther369@Admin', 12).then(console.log)"
```

---

## 🔧 Common Issues & Solutions

### Issue 1: "Cannot connect to MongoDB"

**Solution:**
- MongoDB Atlas mein IP whitelist check karo
- Connection string sahi hai ki nahi check karo
- Network access mein 0.0.0.0/0 add karo

### Issue 2: "Port 5000 already in use"

**Solution:**
```bash
# Process find karo
sudo lsof -i :5000

# Process kill karo
sudo kill -9 <PID>

# Ya port change karo .env mein
PORT=5001
```

### Issue 3: "502 Bad Gateway"

**Solution:**
```bash
# Backend running hai ki nahi check karo
pm2 status

# Nginx error log check karo
sudo tail -f /var/log/nginx/error.log

# Backend restart karo
pm2 restart panther369-backend
```

### Issue 4: CORS Error

**Solution:**
Backend `.env` mein FRONTEND_URL sahi set karo:
```env
FRONTEND_URL=https://aapka-domain.com
```

### Issue 5: Frontend Blank Page

**Solution:**
```bash
# Build check karo
cd /var/www/panther369/frontend
cat dist/index.html

# Nginx root path check karo
sudo nano /etc/nginx/sites-available/panther369
```

---

## 📝 Important Commands (Yaad Rakhna)

```bash
# Backend restart
pm2 restart panther369-backend

# Backend logs dekhna
pm2 logs panther369-backend

# Nginx restart
sudo systemctl restart nginx

# Nginx config test
sudo nginx -t

# Disk space check
 df -h

# Memory check
free -m

# Process check
htop

# MongoDB status (agar local install kiya hai)
sudo systemctl status mongod
```

---

## 🔄 Updates Kaise Karein

```bash
# Backend update
cd /var/www/panther369/backend
git pull  # agar git use kar rahe hain
npm install
pm2 restart panther369-backend

# Frontend update
cd /var/www/panther369/frontend
git pull
npm install
npm run build
```

---

## 📞 Support

Agar koi problem aati hai toh:

1. **Logs check karo**: `pm2 logs` aur `sudo tail /var/log/nginx/error.log`
2. **Google karo**: Error message copy-paste karke search karo
3. **Hostinger support**: Unka live chat use karo

---

## ✅ Final Checklist

- [ ] VPS setup complete
- [ ] Node.js installed
- [ ] MongoDB connected
- [ ] Backend running on PM2
- [ ] Frontend built
- [ ] Nginx configured
- [ ] SSL certificate installed
- [ ] Firewall configured
- [ ] Default admin created
- [ ] Website accessible on HTTPS

---

**🎉 Congratulations! Aapka Panther369 platform live hai!**

**Admin Panel**: https://aapka-domain.com/admin
**Default Login**: superadmin / Panther369@Admin

---

*Last Updated: March 2025*
*Created for Panther369 Betting Platform*
