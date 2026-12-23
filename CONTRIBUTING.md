# Contributing

[English](#english) | [Bahasa Indonesia](#bahasa-indonesia)

## English

1. Pick an [issue](https://github.com/mufqimuf/lyriccam/issues), or open one before starting something big. `good first issue` is a good place to start.
2. Fork the repo and create a branch.
3. Run the app: `python -m http.server 8770`, then open http://localhost:8770. There is no build step.
4. Run `npm test`. The full test needs Windows, because the Discord reader uses Windows PowerShell.
5. Open a pull request that says what changed and how you tested it.

Keep it simple: vanilla JS, no framework, no new dependency unless it is really needed. Never commit API keys, lyrics files, or other people's Discord messages.

**Add a README in another language:** copy `README.md` to `README.<code>.md` (for example `README.ja.md`), translate it, then add its link to the language line at the top of every README. English is the main version.

## Bahasa Indonesia

1. Pilih [issue](https://github.com/mufqimuf/lyriccam/issues), atau buat dulu sebelum mengerjakan sesuatu yang besar. Label `good first issue` cocok untuk mulai.
2. Fork repo ini lalu buat branch.
3. Jalankan aplikasinya: `python -m http.server 8770`, lalu buka http://localhost:8770. Tidak ada proses build.
4. Jalankan `npm test`. Tes lengkapnya butuh Windows, karena pembaca Discord memakai Windows PowerShell.
5. Buat pull request yang menjelaskan perubahan dan cara mengetesnya.

Tetap sederhana: vanilla JS, tanpa framework, tanpa dependensi baru kecuali benar-benar perlu. Jangan commit API key, file lirik, atau pesan Discord orang lain.

**Menambah README bahasa lain:** salin `README.md` jadi `README.<kode>.md` (misalnya `README.ja.md`), terjemahkan, lalu tambahkan tautannya ke baris bahasa di atas semua README. Versi utamanya bahasa Inggris.
