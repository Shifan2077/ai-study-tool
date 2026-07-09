# 📚 AI Study Tool

An AI-powered study platform that transforms traditional study material into an interactive learning experience. Users can upload documents, analyze important questions, interact with an AI tutor, and generate personalized learning resources.

> Built as a full-stack application using Angular, Node.js, Python, PostgreSQL, and AI technologies.

---

## ✨ Features

- 📄 Upload and process study materials
- 🤖 AI-powered document analysis
- 📚 AI Tutor for contextual question answering
- 📝 Important Question Analysis from previous papers
- 🎯 Flashcard Generation
- ❓ Quiz Generation
- 📊 Student Progress Tracking
- 🔍 Semantic Search using Vector Embeddings
- 🔐 Secure Authentication
- 🐳 Docker Support

---

## 🏗️ Architecture

```
                +----------------------+
                |      Angular UI      |
                +----------+-----------+
                           |
                    REST API Requests
                           |
                +----------v-----------+
                |  Node.js Backend     |
                |  Express + JWT Auth  |
                +----------+-----------+
                           |
        +------------------+------------------+
        |                                     |
        |                                     |
+-------v--------+                  +---------v---------+
| PostgreSQL DB  |                  | Python AI Service |
| User Metadata  |                  | Document Analysis |
+----------------+                  +---------+---------+
                                              |
                                              |
                                   NLP / OCR / TF-IDF
```

---

## 🛠️ Tech Stack

### Frontend

- Angular
- TypeScript
- Tailwind CSS
- DaisyUI

### Backend

- Node.js
- Express.js
- Prisma ORM
- PostgreSQL
- JWT Authentication

### AI Service

- Python
- Flask
- OCR
- TF-IDF
- NLP

### Tools

- Docker
- Nginx
- Git
- GitHub

---

## 📂 Repository Structure

```
ai-study-tool/
│
├── frontend/              # Angular Frontend
│
├── backend/               # Node.js Backend
│
├── ai-service/            # Python AI Service
│
└── README.md
```

---

## 🚀 Getting Started

### Clone Repository

```bash
git clone https://github.com/YOUR_USERNAME/ai-study-tool.git

cd ai-study-tool
```

---

### Frontend

```bash
cd frontend

npm install

ng serve
```

Runs on:

```
http://localhost:4200
```

---

### Backend

```bash
cd backend

npm install

npm run dev
```

---

### AI Service

```bash
cd ai-service

pip install -r requirements.txt

python main.py
```

---

## 📌 Future Improvements

- AI-generated notes
- Personalized study recommendations
- Voice-enabled AI tutor
- Smart revision planner
- PDF summarization
- Learning analytics dashboard

---

## 📷 Screenshots

> Add screenshots here.

```
docs/screenshots/
```

Examples:

- Landing Page
- Dashboard
- AI Tutor
- Upload Page
- Quiz Generator
- Flashcards

---

## 🤝 Contributing

Contributions are welcome.

Feel free to fork the repository and submit a pull request.

---

## 📄 License

This project is licensed under the MIT License.

---

## 👨‍💻 Author and Team

**Md. Shifan Sajid Nagarji**
**Soham Milind Chitale**

- GitHub: https://github.com/Shifan2077
- GitHub: https://github.com/iamsoham10
