JASS — Just a Sorting System (Frontend)

Dashboard web (Vite + React + TS) para monitorar pallets, analisar qualidade com visualização 3D e acompanhar os 6 motores do Hexapod.

Este repositório é apenas o Frontend. O Backend é plugado via um endpoint HTTP configurável dentro do app.

Requisitos

Node.js ≥ 18

npm ≥ 9

Um backend exposto via HTTP (com CORS habilitado para o origin do front)


Como rodar o Frontend (Dev)
# 1) Instalar dependências
npm install

# 2) Subir o servidor de dev (Vite)
npm run dev


Acesse: http://localhost:5173

No topo do app, clique no ícone de banco de dados → Configurar Dados → informe o endpoint do backend
(ex.: http://localhost:8000/api/data) e Salvar.

Dica: se quiser usar outra porta, rode npm run dev -- --port 3000.

O que o Backend precisa expor

Rota: GET /api/data (ou a que você configurou no modal)

CORS: permitir o origin do front (ex.: http://localhost:5173)

Resposta (JSON) no formato abaixo:

{
  "pallets": [
    {
      "id": 14,
      "score": 75,
      "problems": ["Irregularidade", "Densidade irregular"],
      "timestamp": "2025-01-15T09:05:00.000Z"
    }
  ],
  "motors": [
    { "id": 1, "velocity": 150, "temperature": 70 },
    { "id": 2, "velocity": 155, "temperature": 64 },
    { "id": 3, "velocity": 192, "temperature": 89 },
    { "id": 4, "velocity": 145, "temperature": 72 },
    { "id": 5, "velocity": 168, "temperature": 65 },
    { "id": 6, "velocity": 178, "temperature": 75 }
  ]
}

Habilitando CORS (exemplos rápidos)

FastAPI (Python)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/data")
def get_data():
    return {...}  # JSON no formato acima


Express (Node)

import express from "express";
import cors from "cors";

const app = express();
app.use(cors({ origin: "http://localhost:5173" }));

app.get("/api/data", (req, res) => {
  res.json({ ... }); // JSON no formato acima
});

app.listen(8000, () => console.log("API em http://localhost:8000"));

Scripts úteis

npm run dev – servidor de desenvolvimento (HMR)

npm run build – build de produção (gera dist/)

npm run preview – pré-visualiza o build (npm run build && npm run preview)

Estrutura (resumo)
src/
  JASSSytem.tsx        # página principal
  Pallet3DModel.jsx    # visualização 3D
  assets/              # imagens/fonts/etc
index.html
vite.config.ts
tailwind.config.js

Solução de problemas

CORS error no console
➜ Confirme que o backend permite o origin http://localhost:5173.

Porta ocupada
➜ npm run dev -- --port 3000 e acesse http://localhost:3000.

Tela em branco
➜ Veja o console do navegador (F12). Quase sempre é endpoint errado no modal “Configurar Dados”.

Licença

Se não tiver uma preferência, pode usar MIT (curta e comum para frontends).
Caso não queira licença, omita esta seção.

Observações sobre seu README atual

Remova o bloco “React + TypeScript + Vite / ESLint …” do template: ele não ajuda quem vai rodar o projeto.

Evite pôr comandos dentro do mesmo bloco que textos – isso quebra a formatação.

Deixe os passos na ordem em que a pessoa realmente precisa executar.