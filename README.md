# Kerber Imóveis · Indicadores Comerciais

Painel interno para registrar, acompanhar e comparar os resultados comerciais das equipes da Kerber Imóveis.

<p align="center">
  <strong>CANOAS · POA · POA ZS · VIAMÃO</strong>
</p>

**Acesse o dashboard:** [kerberimoveis.github.io/kerber-indicadores-comerciais](https://kerberimoveis.github.io/kerber-indicadores-comerciais/)

---

## Visão geral

O sistema centraliza os lançamentos comerciais diários e semanais, apresenta o desempenho por equipe e permite gerar relatórios em PDF e receber resumos automáticos por e-mail.

### Indicadores diários

- **Pré-Cadastros**
- **Mesas Marcadas**
- **Fechamentos**
- **Assinaturas**

### Equipes

| Equipe | Identidade visual |
|---|---|
| CANOAS | Vermelho · Esparta |
| POA | Azul · Celta |
| POA ZS | Amarelo · Ultras |
| VIAMÃO | Verde · Persa |

## Funcionalidades

### Lançamentos e acompanhamento

- Lançamento diário por equipe e data.
- Painel **Visão do dia anterior**, que apresenta os resultados do dia anterior por padrão e permite consultar outras datas.
- Identificação das equipes que ainda não realizaram o lançamento diário.
- Lançamento semanal por equipe, com seleção da semana e identificação do período correspondente.
- Total semanal de Pré-Cadastros calculado automaticamente a partir dos lançamentos diários.
- Campos semanais preenchidos manualmente: **Aprovados Compra**, **Aprovado sem Condição** e **Reprovados**.
- Cálculo automático do percentual de **Comparecimento em Mesa** (Fechamentos ÷ Mesas Marcadas × 100).
- Cálculo automático do percentual de **Fechamento em Mesa** (Assinaturas ÷ Fechamentos × 100).
- Indicadores e gráficos de desempenho com alternância entre visualização **Diária** e **Semanal**.
- Filtros de período atualizados automaticamente ao alterar as datas ou o tipo de visualização.
- Períodos sem lançamento aparecem como lacunas nos gráficos; no painel, equipes sem lançamento são identificadas como **“Sem lançamento”** e consideradas como zero nos totais.

### Relatórios em PDF

Na aba **Desempenho**, estão disponíveis três opções:

- **Gerar resumo diário (PDF):** relatório dos indicadores diários, com resultados por equipe.
- **Gerar resumo semanal (PDF):** consolidação da semana selecionada, com indicadores e resultados semanais.
- **Exportar dados selecionados (PDF):** exportação dos dados conforme o período e a visualização escolhidos.

Os resumos em PDF seguem a estrutura e as informações dos relatórios enviados por e-mail. O relatório semanal também apresenta os lançamentos pendentes no período, discriminados por equipe.

### Distratos

- Registro pelo botão **Comunicar distrato**.
- Campos: nome do cliente, equipe e data do distrato.
- A data informada não pode ser futura.
- Os distratos são considerados nos relatórios e podem ser consultados por equipe.

### Relatórios automáticos por e-mail

- **Relatório diário:** referente ao dia anterior, com indicadores gerais, resultados por equipe, distratos e dias sem lançamento.
- **Relatório semanal:** consolidação da semana completa anterior, de segunda-feira a domingo, incluindo os resultados e os lançamentos pendentes por equipe.
- Os envios são realizados por Edge Functions do Supabase e dependem da implantação das funções, configuração dos Secrets e criação dos agendamentos no Supabase Cron.

> **Importante:** os indicadores diários representam os números lançados em cada data, não valores acumulados. O sistema permite um lançamento por equipe/data e um lançamento semanal por equipe/semana.

## Como utilizar

### Lançamento diário

1. Acesse o [dashboard](https://kerberimoveis.github.io/kerber-indicadores-comerciais/).
2. Abra **Lançamento diário**.
3. Selecione a equipe e a data.
4. Informe Pré-Cadastros, Mesas Marcadas, Fechamentos e Assinaturas.
5. Clique em **Salvar lançamento do dia**.

### Lançamento semanal

1. Abra **Lançamento Semanal**.
2. Selecione a equipe e a semana desejada.
3. Confira o total automático de Pré-Cadastros.
4. Informe Aprovados Compra, Aprovado sem Condição e Reprovados.
5. Confira os percentuais calculados automaticamente e salve o lançamento.

Quando o denominador de um percentual for zero, o sistema apresenta **—**.

### Consultar desempenho e gerar PDFs

1. Abra a aba **Desempenho**.
2. Escolha a visualização **Diária** ou **Semanal**.
3. Defina o período desejado nos filtros.
4. Use **Gerar resumo diário (PDF)** ou **Gerar resumo semanal (PDF)** para criar os relatórios.
5. Use **Exportar dados selecionados (PDF)** para exportar a consulta atual.

### Comunicar um distrato

1. Na seção **Lançamento diário**, clique em **Comunicar distrato**.
2. Informe o nome do cliente, a equipe e a data.
3. Confirme o registro. Não é permitido informar uma data futura.

## Configuração dos relatórios por e-mail

Os relatórios são enviados por Edge Functions hospedadas no Supabase:

- `relatorio-diario`: prepara o relatório do dia anterior, considerando o fuso `America/Sao_Paulo`.
- `relatorio-semanal`: consolida a semana anterior completa, de segunda-feira a domingo.

O relatório semanal deve ser executado na segunda-feira às 00h00 no horário de Brasília, equivalente a segunda-feira às 03h00 UTC no Supabase Cron. A expressão de agendamento é:

```cron
0 3 * * 1
```

A execução automática depende de cada Edge Function estar implantada e de seu respectivo agendamento estar ativo no Supabase Cron.

### Secrets e credenciais

As funções utilizam os Secrets configurados no Supabase para acessar o banco de dados e o servidor SMTP. O segredo `CRON_SECRET` autoriza a execução por meio do cabeçalho `x-cron-secret`.

Os destinatários dos e-mails são definidos na configuração da função/Secret correspondente. As credenciais SMTP, `SUPABASE_SERVICE_ROLE_KEY` e `CRON_SECRET` devem permanecer exclusivamente nos Secrets do Supabase.

**Nunca coloque senhas, tokens, `service_role` ou outros segredos no `index.html), no GitHub ou em qualquer código executado no navegador.**

## Correções de lançamentos

O dashboard não oferece edição ou exclusão pública dos lançamentos. Caso seja necessário corrigir um registro, solicite o ajuste ao administrador responsável pelo Supabase.

O banco também aplica restrições para impedir lançamentos duplicados por equipe e período.

## Tecnologias

- **HTML, CSS e JavaScript:** interface e funcionalidades do dashboard.
- **Supabase:** banco de dados, API, políticas de acesso e Edge Functions.
- **Nodemailer:** envio dos relatórios por SMTP.
- **Chart.js:** gráficos comparativos.
- **jsPDF:** geração dos relatórios em PDF.
- **GitHub Pages:** hospedagem do dashboard.

## Estrutura do projeto

```text
kerber-indicadores-comerciais/
├── index.html
├── README.md
├── supabase/
│   ├── schema.sql
│   ├── indicadores_semanais.sql
│   └── distratos.sql
├── LOGO KERBER.jpeg
├── LOGO SPARTA.png
├── LOGO CELTA.png
├── LOGO ULTRAS.png
└── LOGO PERSA.png
```

- `index.html`: aplicação do dashboard.
- `supabase/schema.sql`: estrutura dos indicadores diários e respectivas regras de acesso.
- `supabase/indicadores_semanais.sql`: estrutura e políticas dos lançamentos semanais.
- `supabase/distratos.sql`: estrutura e políticas dos registros de distratos.
- Arquivos de imagem: identidade visual da Kerber Imóveis e das equipes.

## Configuração do Supabase

Estas instruções são destinadas à configuração ou recriação do ambiente.

1. Crie um projeto no [Supabase](https://supabase.com/).
2. Abra o **SQL Editor** do projeto.
3. Execute o conteúdo de `supabase/schema.sql`.
4. Execute `supabase/indicadores_semanais.sql` para criar/configurar os lançamentos semanais.
5. Execute `supabase/distratos.sql` para criar/configurar os registros de distratos.
6. Em **Project Settings → API**, obtenha a **Project URL** e a chave pública **Publishable** (ou a chave legada **anon**).
7. Configure no `index.html` as constantes `SUPABASE_URL` e `SUPABASE_ANON_KEY`.

Use somente a chave pública Publishable/anon no frontend. Ela foi projetada para uso no navegador e deve ter suas operações limitadas pelas políticas RLS do banco.

### Estrutura dos dados

A tabela `public.indicadores_diarios` armazena os seguintes campos principais:

| Campo | Descrição |
|---|---|
| `data` | Data do lançamento |
| `equipe` | CANOAS, POA, POA ZS ou VIAMÃO |
| `pre_cadastros` | Quantidade de pré-cadastros |
| `mesas_marcadas` | Quantidade de mesas marcadas |
| `fechamentos` | Quantidade de fechamentos |
| `assinaturas` | Quantidade de assinaturas |
| `criado_em` | Data e hora de criação do registro |

Os lançamentos semanais ficam em `public.indicadores_semanais`. Os distratos ficam em `public.distratos`, com nome do cliente, equipe e data.

## Publicação

O dashboard é publicado pelo GitHub Pages a partir da branch principal `main`:

[https://kerberimoveis.github.io/kerber-indicadores-comerciais/](https://kerberimoveis.github.io/kerber-indicadores-comerciais/)

Após um commit na branch `main`, aguarde a conclusão da publicação. Se a versão atualizada não aparecer, atualize o navegador com **Ctrl + F5**.

## Acesso e segurança

O dashboard foi desenvolvido para uso sem login. Por esse motivo, as operações permitidas pela chave pública do Supabase são acessíveis sem autenticação.

Atualmente, as tabelas de indicadores diários, indicadores semanais e distratos possuem **RLS habilitado**. As roles `anon` e `authenticated` têm permissões de tabela limitadas a `SELECT` e `INSERT`; as policies validam os dados permitidos para inserção. Não há permissões de tabela para `UPDATE`, `DELETE`, `TRUNCATE`, `TRIGGER` ou `REFERENCES) para essas roles.

**Atenção à privacidade:** como a leitura pública está habilitada nas três tabelas, os dados dos indicadores e também os nomes registrados em distratos podem ser consultados por meio da API pública do Supabase. O endereço do dashboard não funciona como controle de identidade. Compartilhe-o somente com quem deve utilizar o sistema e não registre informações além das necessárias.

As políticas RLS reduzem as operações permitidas, mas não impedem, por si só, tentativas automatizadas de inserção indevida. Uma proteção adicional contra abuso e uma camada de acesso restrito aos dados pessoais exigiriam autenticação ou intermediação por Edge Function.

Nunca exponha credenciais privadas, senhas SMTP, `CRON_SECRET` ou a chave `service_role` no frontend ou no repositório.

---

**Kerber Imóveis** · Painel interno de indicadores comerciais
