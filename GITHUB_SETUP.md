# 📦 Amethyst Panel - GitHub Setup Guide

## 🚀 Step-by-Step Instructions to Add to Your GitHub Account

### Step 1: Create a GitHub Repository

1. Go to https://github.com/new
2. **Repository name**: `amethyst-panel` (or any name you prefer)
3. **Description**: `A modern, beautiful Minecraft server management panel`
4. Choose **Public** or **Private** (your choice)
5. **DO NOT** initialize with README, .gitignore, or license (we already have these)
6. Click **Create repository**

### Step 2: Get Your Repository URL

After creating, you'll see a URL like:
```
https://github.com/YOUR_USERNAME/amethyst-panel.git
```

### Step 3: Connect and Push (Run These Commands)

Open your terminal and run:

```bash
# Go to the project directory
cd /tmp/amethyst-panel

# Add your GitHub repository as the remote origin
git remote add origin https://github.com/YOUR_USERNAME/amethyst-panel.git

# Push the code to GitHub
git push -u origin main
```

### Step 4: Verify on GitHub

1. Go to `https://github.com/YOUR_USERNAME/amethyst-panel`
2. You should see all your files uploaded!

---

## 🔐 Alternative: Using SSH (More Secure)

If you have SSH keys set up with GitHub:

```bash
cd /tmp/amethyst-panel
git remote add origin git@github.com:YOUR_USERNAME/amethyst-panel.git
git push -u origin main
```

---

## 📋 What to Include in Your README

Your repository already has a README.md, but you might want to update it with:

- Your GitHub username in the clone instructions
- Any personal notes or customization you made
- Screenshots once you have the panel running

---

## 🎨 Optional: Add Topics/Tags

On your GitHub repository page:
1. Click the gear icon next to "About"
2. Add topics like: `minecraft`, `server-panel`, `nextjs`, `docker`, `typescript`

---

## 🔧 Quick Reference Commands

```bash
# Check current git status
git status

# View commit history
git log --oneline

# Pull latest changes (if you work on multiple computers)
git pull origin main

# Make new changes and push
git add .
git commit -m "Your update message"
git push origin main
```

---

## ❓ Troubleshooting

### "fatal: remote origin already exists"
```bash
git remote remove origin
git remote add origin https://github.com/YOUR_USERNAME/amethyst-panel.git
```

### Authentication failed
- Use a **Personal Access Token** instead of your password
- Go to GitHub → Settings → Developer settings → Personal access tokens → Generate new token
- Give it "repo" permissions
- Use the token as your password when prompted

### "Permission denied"
Make sure you're the owner of the repository or have been added as a collaborator.

---

## 🎉 That's It!

Your Amethyst Panel is now on GitHub! You can:
- Share the link with others
- Access it from anywhere
- Track changes over time
- Collaborate with others

**Repository URL**: https://github.com/YOUR_USERNAME/amethyst-panel

---

## 🖼️ Next Steps

1. **Add screenshots** to your README once it's running
2. **Create releases** when you hit milestones
3. **Enable GitHub Issues** for bug tracking
4. **Add a LICENSE** file (MIT is recommended)
5. **Set up GitHub Actions** for automated testing/deployment

Good luck! 🚀
