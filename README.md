# Kerber Imóveis · Indicadores Comerciais

Painel interno para registrar e acompanhar os resultados diários e semanais das equipes da Kerber Imóveis. O dashboard reúne os lançamentos em um único lugar e apresenta comparativos por equipe e por período.

<p align="center">
  <strong>CANOAS · POA · POA ZS · VIAMÃO</strong>
</p>

**Acesse o painel:** [kerberimoveis.github.io/kerber-indicadores-comerciais](https://kerberimoveis.github.io/kerber-indicadores-comerciais/)

---

## Visão geral

O sistema foi desenvolvido para facilitar o acompanhamento dos indicadores comerciais, com uma interface adaptada para computadores e celulares.

### Indicadores acompanhados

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

- Lançamento diário dos indicadores por equipe e data.
- Painel **Visão do dia anterior**, com possibilidade de selecionar outra data e identificação das equipes sem lançamento.
- Quatro gráficos comparativos diários, com filtro de período e início padrão na semana atual (segunda-feira até hoje).
- Alternância entre visualização **Diária** e **Semanal** em Desempenho por equipe.
- Lançamento semanal por equipe, com seleção de semana e exibição do intervalo completo de datas.
- Cálculo automático do total semanal de Pré-Cadastros a partir dos lançamentos diários.
- Campos semanais manuais para Aprovados Compra, Aprovado sem Condição e Reprovados.
- Cálculo automático dos percentuais de Comparecimento em Mesa (Fechamentos ÷ Mesas Marcadas) e Fechamento em Mesa (Assinaturas ÷ Fechamentos).
- Gráficos semanais para os indicadores de produção, aprovação e percentuais.
- Registro de distratos pelo botão **Comunicar distrato**, com nome do cliente, equipe e data.
- Relatório diário automático por e-mail, com totais gerais, resultados por equipe, distratos e equipes sem lançamento. O envio é realizado pela Edge Function `relatorio-diario`, conforme o agendamento configurado no Supabase.
- Modelo de relatório semanal por e-mail, com consolidação dos indicadores diários, lançamentos semanais, percentuais, destaques por equipe, distratos e equipes sem lançamento. A Edge Function `relatorio-semanal` envia a semana completa anterior (segunda-feira a domingo).
- Períodos sem lançamento são exibidos como lacunas nos gráficos; no painel, equipes sem lançamento aparecem identificadas como **“Sem lançamento”** e entram com zero nos totais.
- Tratamento de falhas de conexão, com até três tentativas nas consultas de leitura.

> **Importante:** os números são lançamentos diários, não valores acumulados. Cada equipe pode registrar apenas um lançamento por data e um lançamento semanal por equipe/semana.

## Como utilizar

1. Abra o [dashboard](https://kerberimoveis.github.io/kerber-indicadores-comerciais/).
2. No formulário **Lançamento diário**, selecione a equipe e a data.
3. Informe os valores de Pré-Cadastros, Mesas Marcadas, Fechamentos e Assinaturas.
4. Clique em **Salvar lançamento do dia**.
5. Consulte a **Visão do dia anterior** e os gráficos comparativos.
6. Para analisar outro intervalo, altere os campos **De** e **Até** e clique em **Atualizar gráficos**.

### Lançamento semanal

1. Na seção **Lançamento Semanal**, selecione a equipe e a semana desejada.
2. Confira o total automático de Pré-Cadastros, calculado a partir dos lançamentos diários daquela equipe na semana.
3. Informe Aprovados Compra, Aprovado sem Condição e Reprovados.
4. Confira os percentuais calculados automaticamente. Quando o denominador for zero, o percentual é exibido como `—`.
5. Salve o lançamento semanal. Cada equipe possui um registro por semana; correções devem ser solicitadas ao administrador.

### Comunicação de distratos

1. Na seção **Lançamento diário**, clique em **Comunicar distrato**.
2. Informe o nome do cliente, a equipe e a data do distrato.
3. Confirme o registro. A data não pode ser futura.

### Relatório automático por e-mail

A Edge Function `relatorio-diario`, hospedada no Supabase, prepara e envia o relatório referente ao dia anterior no fuso `America/Sao_Paulo`. O relatório inclui os quatro indicadores, resultados por equipe, distratos discriminados por equipe e equipes sem lançamento.

- O envio depende da Edge Function estar implantada, dos segredos estarem configurados e do agendamento do Supabase Cron estar ativo.
- Os destinatários são configurados pelo segredo `REPORT_TO`. Para enviar a mais de um endereço, informe os e-mails separados por vírgula.
- A função utiliza `CRON_SECRET` no cabeçalho `x-cron-secret` para autorizar a execução manual ou agendada.
- As credenciais SMTP e a chave `SUPABASE_SERVICE_ROLE_KEY` devem permanecer exclusivamente nos Secrets do Supabase. Nunca as coloque no `index.html` ou no repositório.
- Para testar manualmente, envie uma requisição `POST` à função com o cabeçalho `x-cron-secret` contendo o valor de `CRON_SECRET`. O corpo pode ser `{}`.

A configuração do relatório é independente dos e-mails de autenticação do Supabase.

#### Relatório semanal

A Edge Function `relatorio-semanal` utiliza os mesmos Secrets SMTP e de acesso ao Supabase do relatório diário. Ela calcula automaticamente a semana anterior completa (segunda-feira a domingo), no fuso `America/Sao_Paulo`, e envia o resumo consolidado, os indicadores semanais por equipe, os percentuais, os destaques, os distratos do período e os lançamentos pendentes. O agendamento desejado é todo domingo às 00:00 (horário de Brasília). Como o Supabase Cron utiliza UTC, o horário correspondente é domingo às 03:00 UTC (`0 3 * * 0`). Para habilitar o envio, implante `supabase/functions/relatorio-semanal/index.ts` no Supabase e crie esse agendamento próprio no Supabase Cron. A função também pode ser testada manualmente com `POST` e o cabeçalho `x-cron-secret`, da mesma forma que o relatório diário.

### Correções de lançamentos

O sistema impede mais de um lançamento para a mesma equipe na mesma data. No momento, não há edição ou exclusão pública pelo dashboard. Se um lançamento precisar de correção, solicite ao administrador (Gustavo), que fará o ajuste diretamente no Supabase.

## Tecnologias

- **HTML, CSS e JavaScript:** estrutura, estilo e funcionalidades da interface.
- **Supabase:** banco de dados, API e Edge Functions.
- **Nodemailer:** envio dos relatórios por SMTP.
- **Chart.js:** geração dos gráficos comparativos.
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
- `supabase/schema.sql`: estrutura dos indicadores diários, validações e políticas de acesso.
- `supabase/indicadores_semanais.sql`: estrutura e políticas da tabela de lançamentos semanais.
- `supabase/distratos.sql`: estrutura e políticas da tabela de distratos.
- Arquivos de imagem: identidade visual da Kerber Imóveis e das equipes.

## Configuração do Supabase

Estas instruções são destinadas à configuração ou recriação do ambiente.

1. Crie um projeto no [Supabase](https://supabase.com/).
2. No projeto, abra o **SQL Editor**.
3. Execute o conteúdo de `supabase/schema.sql`.
4. Para habilitar os lançamentos semanais, execute `supabase/indicadores_semanais.sql`.
5. Para habilitar os registros de distratos, execute `supabase/distratos.sql`.
6. Em **Project Settings → API**, obtenha a **Project URL** e a chave pública **Publishable** (ou a chave legada **anon**).
7. No `index.html`, configure as constantes `SUPABASE_URL` e `SUPABASE_ANON_KEY` com esses valores.

Use somente a chave pública Publishable/anon no frontend. **Nunca coloque uma chave `service_role`, secret ou outra credencial privada no HTML, no navegador ou no repositório.**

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

Os lançamentos semanais são armazenados em `public.indicadores_semanais`. Os distratos são armazenados em `public.distratos`, incluindo nome do cliente, equipe e data do distrato.

## Publicação

O dashboard é hospedado pelo GitHub Pages neste endereço:

[https://kerberimoveis.github.io/kerber-indicadores-comerciais/](https://kerberimoveis.github.io/kerber-indicadores-comerciais/)

As alterações publicadas na branch principal `main` são disponibilizadas pelo processo de publicação configurado no repositório. Após um novo commit, aguarde a conclusão da publicação; se necessário, atualize o navegador com **Ctrl + F5**.

## Acesso e segurança

O dashboard foi configurado para uso interno sem exigir login. Por isso, as operações de leitura e envio de lançamentos estão disponíveis publicamente por meio da chave pública do Supabase.

As políticas do banco controlam as operações permitidas para cada tabela. Nos lançamentos diários, o dashboard permite consultar indicadores e inserir novos lançamentos válidos, sem edição ou exclusão pública. As tabelas de lançamentos semanais e distratos possuem políticas próprias.

**Atenção:** como não há autenticação de usuários, o endereço do painel não funciona como controle de identidade. Compartilhe o link somente com as pessoas que devem utilizar o sistema. Nunca exponha credenciais privadas do Supabase, senhas SMTP, `CRON_SECRET` ou a chave `service_role`.

---

**Kerber Imóveis** · Painel interno de indicadores comerciais
