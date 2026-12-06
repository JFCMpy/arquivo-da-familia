# Arquivo da família

Site estático com documentos pessoais. **Todo o conteúdo em `data/` está criptografado** (AES-256-GCM, chave derivada de uma senha por PBKDF2-SHA256). Sem a senha, os arquivos são ilegíveis.

- `index.html`: interface (decifra no próprio navegador).
- `sw.js`: service worker que decifra cada arquivo ao abrir (PDF, foto, vídeo, áudio).
- `config.json`: sal e número de iterações (públicos por natureza).

Nenhum dado pessoal está em texto aberto neste repositório.
