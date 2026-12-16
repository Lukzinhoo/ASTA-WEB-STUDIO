<div align="center">

<img src="./assets/asta-banner.png" alt="ASTA WEB STUDIO" width="650"/>

# ASTA WEB STUDIO

**Tecnologia, design e inovação para transformar sua presença digital.**

[![Website](https://img.shields.io/badge/SITE_OFICIAL-ACESSAR-D90429?style=for-the-badge&logo=googlechrome&logoColor=white)](https://astawebstudio.online)
[![GitHub](https://img.shields.io/badge/GITHUB-REPOSITÓRIO-111111?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Lukzinhoo/ASTA-WEB-STUDIO)

![Status](https://img.shields.io/badge/STATUS-PRODUÇÃO-22C55E?style=flat-square)
![Version](https://img.shields.io/badge/PLATAFORMA-WEB-D90429?style=flat-square)
![HTTPS](https://img.shields.io/badge/HTTPS-ATIVO-111111?style=flat-square)

</div>

---

## Sobre a ASTA WEB STUDIO

A **ASTA WEB STUDIO** é uma iniciativa voltada ao desenvolvimento de soluções digitais personalizadas para empresas, profissionais e empreendedores.

Nosso objetivo é transformar ideias em experiências digitais modernas, funcionais e alinhadas às necessidades de cada negócio, combinando tecnologia, design e estratégia.

## Serviços

| Serviço | Descrição |
| :--- | :--- |
| Desenvolvimento Web | Sites profissionais e responsivos |
| Sistemas Web | Soluções personalizadas para negócios |
| Landing Pages | Páginas direcionadas à conversão |
| Design Digital | Interfaces modernas e identidade visual |
| SEO | Otimização para mecanismos de pesquisa |
| Manutenção | Evolução e suporte de plataformas digitais |

## Tecnologias utilizadas

<div align="center">

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![Turso](https://img.shields.io/badge/Turso-4FF8D2?style=for-the-badge&logo=turso&logoColor=black)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)
![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)

</div>

## Funcionalidades da plataforma

- Website institucional.
- Painel administrativo.
- Autenticação administrativa.
- Gerenciamento de conteúdo.
- Gerenciamento de imagens.
- Gerenciamento de mensagens.
- Persistência de dados com Turso.
- API integrada ao backend.
- Configurações de SEO.
- Integração com Google Search Console.

## Arquitetura

```mermaid
flowchart TD
    A[Visitante] --> B[ASTA WEB STUDIO]
    B --> C[Vercel]
    C --> D[Node.js / Express]
    D --> E[Turso Database]
    D --> F[Painel Administrativo]
    G[GitHub] --> C
```

## Infraestrutura

| Componente | Tecnologia |
| :--- | :--- |
| Frontend | HTML, CSS e JavaScript |
| Backend | Node.js e Express |
| Banco de dados | Turso / libSQL |
| Hospedagem | Vercel |
| Domínio | Hostinger |
| Versionamento | Git e GitHub |
| SEO | Google Search Console |

## Segurança

A plataforma utiliza mecanismos de segurança e proteção de dados, incluindo:

- Certificado HTTPS.
- Variáveis de ambiente.
- Gerenciamento de sessões.
- Helmet.
- Rate limiting.
- Controle de origens autorizadas.
- Proteção de credenciais no Git.
- Diretivas de não indexação do painel administrativo.

## SEO e presença digital

- Meta tags personalizadas.
- Open Graph.
- Twitter Cards.
- URL canônica.
- Dados estruturados JSON-LD.
- Sitemap XML.
- Robots.txt.
- Propriedade verificada no Google Search Console.

## Estrutura principal

```text
ASTA-WEB-STUDIO/
├── api/
├── assets/
├── css/
├── js/
├── server/
├── index.html
├── admin.html
├── robots.txt
├── sitemap.xml
├── package.json
├── vercel.json
└── README.md
```

## Executando localmente

### Pré-requisitos

- Node.js
- npm
- Git
- Credenciais válidas de um banco Turso

### Instalação

```bash
git clone https://github.com/Lukzinhoo/ASTA-WEB-STUDIO.git
cd ASTA-WEB-STUDIO
npm ci
```

Configure um arquivo `.env` local com as variáveis necessárias:

```env
TURSO_DATABASE_URL=libsql://seu-banco
TURSO_AUTH_TOKEN=seu-token
SESSION_SECRET=seu-segredo
```

Utilize preferencialmente um banco separado para desenvolvimento.

```bash
node --env-file=.env --watch server/app-turso.js
```

Nunca compartilhe credenciais ou envie o arquivo `.env` ao GitHub.

## Links oficiais

| Plataforma | Endereço |
| :--- | :--- |
| Website | [astawebstudio.online](https://astawebstudio.online) |
| GitHub | [ASTA-WEB-STUDIO](https://github.com/Lukzinhoo/ASTA-WEB-STUDIO) |

<div align="center">

### Luiz José

**Desenvolvedor Web | ASTA WEB STUDIO**

Desenvolvimento de sites, sistemas web e soluções digitais personalizadas.

[![GitHub](https://img.shields.io/badge/GitHub-Lukzinhoo-181717?style=for-the-badge&logo=github)](https://github.com/Lukzinhoo)
[![Website](https://img.shields.io/badge/ASTA_WEB_STUDIO-D90429?style=for-the-badge&logo=googlechrome&logoColor=white)](https://astawebstudio.online)

</div>

---

<div align="center">

**ASTA WEB STUDIO**

Tecnologia que transforma ideias em realidade.

Copyright © 2026 ASTA WEB STUDIO.

</div>

## Backend Supabase

- Node.js 24
- Express
- PostgreSQL
- Supabase Storage
- Vercel

### Desenvolvimento local

Execute npm ci para instalar as dependencias.

Configure as seguintes variaveis no arquivo .env:

- DATABASE_URL
- SUPABASE_URL
- SUPABASE_SECRET_KEY
- SESSION_SECRET

Execute node --env-file=.env scripts/security-migration.cjs
para preparar a tabela de seguranca.

Execute npm run dev para iniciar o servidor.

Execute npm test para validar o backend.

Os testes criam e removem um administrador temporario.
Utilize um banco de teste quando possivel.

O arquivo .env nunca deve ser enviado ao GitHub.

### Site oficial

https://astawebstudio.online

### Contato

- Email: astawebstudio@gmail.com
- Instagram: https://www.instagram.com/astawebstudio/
- WhatsApp: https://wa.me/5581984017739

O envio SMTP pelo painel permanece opcional.
