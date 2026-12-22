# DocuMind – AI-Powered Document Q&A Chatbot

DocuMind is an AI-powered document question-answering application that allows users to upload PDF documents and ask questions about their content. It uses semantic search and Generative AI to provide relevant, context-based answers.

## Features

- Upload PDF documents (maximum 10 MB).
- Extract and process PDF text.
- Split document content into smaller text chunks.
- Store and search document content using Pinecone.
- Use Gemini AI to generate context-aware answers.
- Support conversational follow-up questions.
- Display relevant source references.
- Interactive React-based user interface.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js, Vite |
| Styling | CSS |
| Backend | Node.js, Express.js |
| PDF Processing | pdf-parse |
| Vector Database | Pinecone |
| AI Model | Google Gemini |
| Language | JavaScript |


## Project Architecture

```mermaid
flowchart TD
    A[User] --> B[React + Vite Frontend]
    B -->|Upload PDF| C[Node.js + Express Backend]

    C --> D[PDF Text Extraction]
    D --> E[Text Chunking]
    E --> F[Pinecone Vector Database]

    B -->|Ask Question| C
    C --> G[Semantic Search]
    F --> G

    G --> H[Retrieve Relevant Chunks]
    H --> I[Google Gemini AI]
    I --> J[Generate Context-Based Answer]
    J --> C
    C --> B
    B --> K[Display Answer and Sources]
```


## System Architecture

```mermaid
flowchart TD
    A[User] --> B[React + Vite Frontend]
    B -->|Upload PDF| C[Node.js + Express Backend]

    C --> D[PDF Text Extraction]
    D --> E[Text Chunking]
    E --> F[Pinecone Vector Database]

    B -->|Ask Question| C
    C --> G[Semantic Search]
    F --> G

    G --> H[Retrieve Relevant Chunks]
    H --> I[Google Gemini AI]
    I --> J[Generate Context-Based Answer]
    J --> C
    C --> B
    B --> K[Display Answer and Sources]


## Project Structure

```text
DocuMind/
├── client/
│   ├── src/
│   │   ├── App.jsx
│   │   └── style.css
│   └── package.json
├── server/
│   ├── server.js
│   ├── package.json
│   └── .env
├── .gitignore
└── README.md
```

## Installation and Setup

### Prerequisites

- Node.js (compatible with the installed Pinecone SDK)
- npm
- Google Gemini API key
- Pinecone API key and configured index

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd DocuMind
```

### 2. Configure the backend

```bash
cd server
npm install
```

Create a `.env` file inside the server folder:

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
PINECONE_API_KEY=your_pinecone_api_key
PINECONE_INDEX_HOST=your_pinecone_index_host
```

### 3. Start the backend

```bash
npm run dev
```

Backend runs on:

`http://localhost:5000`

### 4. Configure the frontend

Open another terminal:

```bash
cd client
npm install
npm run dev
```

Frontend runs on:

`http://localhost:5173`

## How to Use

1. Open the DocuMind application.
2. Upload a PDF document.
3. Wait for document processing and indexing.
4. Enter a question related to the uploaded document.
5. View the AI-generated answer and its relevant sources.
6. Continue asking follow-up questions.

## Current Limitations

- Supports PDF documents up to 10 MB.
- Scanned PDFs requiring OCR are not currently supported.
- One active document is maintained per running backend process.
- The active document session is stored in backend memory and needs to be re-established after a backend restart.

## Future Improvements

- Persistent document and session management.
- Support for multiple documents.
- User authentication.
- Cloud deployment.
- Improved document management and retrieval.

## Security

API keys must be stored in environment variables. Never upload `.env` files or expose API credentials in the public repository.

---

**DocuMind – Making document understanding smarter with AI.**