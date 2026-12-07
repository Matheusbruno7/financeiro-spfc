# Financeiro SPFC

Robô que acompanha o **financeiro** e os **jogos** do São Paulo FC e publica um painel no GitHub Pages.

- **Página:** `https://matheusbruno7.github.io/financeiro-spfc/` (depois de ativar o Pages, veja abaixo)
- **Atualização:** automática a cada 3 horas pelo GitHub Actions; só gera commit quando encontra dado novo.

## O que o robô coleta

| Fonte | O que vira | Arquivo |
|---|---|---|
| [Transparência SPFC](https://www.saopaulofc.net/institucional/transparencia/) | Catálogo de todos os documentos publicados (balanços, orçamentos, pareceres, atas…), com a data em que o robô viu cada um pela primeira vez | `docs/dados/documentos.json` |
| PDFs dos balanços anuais (2006 em diante) | Receita total, venda de atletas, TV, patrocínio, bilheteria, sócio-torcedor, licenciamento, despesas financeiras, superávit/déficit, ativo, patrimônio líquido, dívida bancária e tributos parcelados — em R$ mil, com link para o PDF de origem | `docs/dados/financeiro.json` |
| API pública de placares da ESPN | Jogos e resultados (Paulistão, Brasileirão, Copa do Brasil, Libertadores, Sul-Americana…) | `docs/dados/jogos.json` |
| — | Linha do tempo do que mudou: documento novo, balanço novo, jogo marcado, resultado | `docs/dados/novidades.json` |

Os números dos balanços são lidos automaticamente dos PDFs. Os anos recentes foram conferidos;
em PDFs antigos alguns campos ficam vazios (“—”) quando o layout não é reconhecido. Confira no PDF
(link em cada célula da tabela) antes de citar um número.

## Como subir para o GitHub (uma vez)

No terminal, dentro desta pasta (precisa do [Git](https://git-scm.com/download/win) instalado):

```powershell
git init -b main
git add .
git commit -m "Robô e painel do Financeiro SPFC"
git remote add origin https://github.com/Matheusbruno7/financeiro-spfc.git
git push -u origin main
```

Depois, no GitHub:

1. **Settings → Pages → Build and deployment:** Source = *Deploy from a branch*, Branch = `main`, pasta `/docs`. Salve.
2. **Settings → Actions → General → Workflow permissions:** marque *Read and write permissions* (o robô precisa gravar os dados).
3. **Actions → “Robô — coleta de dados” → Run workflow** para rodar a primeira vez na nuvem.

> GitHub Pages em repositório **privado** exige plano pago (Pro/Team). Em conta gratuita, deixe o repositório público.

## Rodar no computador

```powershell
pip install -r requirements.txt
python robo/coletar.py
python -m http.server 8000 -d docs   # abre http://localhost:8000
```

## Estrutura

```
robo/
  coletar.py        # ponto de entrada: roda tudo e registra novidades
  transparencia.py  # raspa a página de Transparência
  financeiro.py     # lê os PDFs dos balanços e extrai os indicadores
  jogos.py          # jogos e resultados (ESPN)
  comum.py          # HTTP, JSON, caminhos
  cache/            # PDFs já lidos (evita baixar de novo a cada execução)
docs/               # site publicado no GitHub Pages
  index.html, app.js, estilo.css
  dados/*.json      # gerados pelo robô
.github/workflows/robo.yml   # agendamento
```

Para forçar a releitura de todos os balanços (ex.: depois de melhorar a extração), aumente
`VERSAO_EXTRATOR` em `robo/financeiro.py`.

Projeto independente, sem vínculo com o São Paulo Futebol Clube.
