import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const TIME_ZONE = "America/Sao_Paulo";
const TEAMS = ["CANOAS", "POA", "POA ZS", "VIAMÃO"] as const;

type DailyRow = {
  equipe: string;
  data: string;
  pre_cadastros: number | null;
  mesas_marcadas: number | null;
  fechamentos: number | null;
  assinaturas: number | null;
};
type WeeklyRow = {
  equipe: string;
  semana_inicio: string;
  aprovados_compra: number | null;
  aprovado_sem_condicao: number | null;
  reprovados: number | null;
};
type DistratoRow = { nome: string; equipe: string | null; data: string };

function todayInSaoPaulo(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const get = (key: string) => parts.find((part) => part.type === key)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Na execução de segunda-feira 00:00, retorna segunda-domingo que acabou de terminar. */
function previousCompleteWeek(): { start: string; end: string } {
  const [year, month, day] = todayInSaoPaulo().split("-").map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));
  const daysSinceMonday = (today.getUTCDay() + 6) % 7;
  const mondayThisWeek = new Date(today);
  mondayThisWeek.setUTCDate(today.getUTCDate() - daysSinceMonday);
  const mondayPreviousWeek = new Date(mondayThisWeek);
  mondayPreviousWeek.setUTCDate(mondayThisWeek.getUTCDate() - 7);
  const sundayPreviousWeek = new Date(mondayPreviousWeek);
  sundayPreviousWeek.setUTCDate(mondayPreviousWeek.getUTCDate() + 6);
  return {
    start: mondayPreviousWeek.toISOString().slice(0, 10),
    end: sundayPreviousWeek.toISOString().slice(0, 10),
  };
}

function brDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}
function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]!);
}
function num(value: number | null | undefined): number {
  return Number(value ?? 0);
}
function fmt(value: number): string {
  return value.toLocaleString("pt-BR");
}
function percent(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator * 100 : null;
}
function fmtPercent(value: number | null): string {
  return value === null ? "—" : value.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const cronSecret = Deno.env.get("CRON_SECRET");
  if (!cronSecret || request.headers.get("x-cron-secret") !== cronSecret) {
    return new Response("Unauthorized", { status: 401 });
  }

  const requiredSecrets = [
    "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SMTP_HOST", "SMTP_PORT",
    "SMTP_USER", "SMTP_PASS", "SMTP_FROM", "REPORT_TO",
  ];
  const missing = requiredSecrets.filter((key) => !Deno.env.get(key));
  if (missing.length) {
    return new Response(JSON.stringify({ error: "Missing environment secrets", missing }), {
      status: 500, headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const { start, end } = previousCompleteWeek();
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const [
      { data: dailyData, error: dailyError },
      { data: weeklyData, error: weeklyError },
      { data: distratoData, error: distratoError },
    ] = await Promise.all([
      supabase.from("indicadores_diarios")
        .select("equipe,data,pre_cadastros,mesas_marcadas,fechamentos,assinaturas")
        .gte("data", start).lte("data", end),
      supabase.from("indicadores_semanais")
        .select("equipe,semana_inicio,aprovados_compra,aprovado_sem_condicao,reprovados")
        .eq("semana_inicio", start),
      supabase.from("distratos")
        .select("nome,equipe,data")
        .gte("data", start).lte("data", end)
        .order("equipe", { ascending: true }).order("nome", { ascending: true }),
    ]);

    if (dailyError) throw new Error("Erro ao consultar indicadores diários: " + dailyError.message);
    if (weeklyError) throw new Error("Erro ao consultar indicadores semanais: " + weeklyError.message);
    if (distratoError) throw new Error("Erro ao consultar distratos: " + distratoError.message);

    const daily = (dailyData ?? []) as DailyRow[];
    const weekly = (weeklyData ?? []) as WeeklyRow[];
    const distratos = (distratoData ?? []) as DistratoRow[];

    const rows = TEAMS.map((equipe) => {
      const teamDaily = daily.filter((row) => row.equipe === equipe);
      const week = weekly.find((row) => row.equipe === equipe);
      const sum = (key: keyof Pick<DailyRow, "pre_cadastros" | "mesas_marcadas" | "fechamentos" | "assinaturas">) =>
        teamDaily.reduce((total, row) => total + num(row[key]), 0);
      const pre = sum("pre_cadastros");
      const mesas = sum("mesas_marcadas");
      const fechamentos = sum("fechamentos");
      const assinaturas = sum("assinaturas");
      return {
        equipe, diasLancados: new Set(teamDaily.map((row) => row.data)).size,
        pre, mesas, fechamentos, assinaturas,
        aprovadosCompra: num(week?.aprovados_compra),
        aprovadoSemCondicao: num(week?.aprovado_sem_condicao),
        reprovados: num(week?.reprovados),
        temLancamentoSemanal: Boolean(week),
        comparecimento: percent(fechamentos, mesas),
        fechamento: percent(assinaturas, fechamentos),
      };
    });

    const totals = rows.reduce((sum, row) => ({
      pre: sum.pre + row.pre,
      mesas: sum.mesas + row.mesas,
      fechamentos: sum.fechamentos + row.fechamentos,
      assinaturas: sum.assinaturas + row.assinaturas,
      aprovadosCompra: sum.aprovadosCompra + row.aprovadosCompra,
      aprovadoSemCondicao: sum.aprovadoSemCondicao + row.aprovadoSemCondicao,
      reprovados: sum.reprovados + row.reprovados,
    }), {
      pre: 0, mesas: 0, fechamentos: 0, assinaturas: 0,
      aprovadosCompra: 0, aprovadoSemCondicao: 0, reprovados: 0,
    });

    const leaders = [
      ["Pré-Cadastros", "pre"], ["Mesas Marcadas", "mesas"],
      ["Fechamentos", "fechamentos"], ["Assinaturas", "assinaturas"],
      ["Aprovados Compra", "aprovadosCompra"],
    ] as const;
    const leaderHtml = leaders.map(([label, key]) => {
      const highest = Math.max(...rows.map((row) => row[key]));
      const winners = highest > 0 ? rows.filter((row) => row[key] === highest).map((row) => row.equipe) : [];
      return winners.length
        ? `<li><b>${label}:</b> ${winners.map(escapeHtml).join(", ")} (${fmt(highest)})</li>`
        : "";
    }).filter(Boolean).join("");

    const teamRows = rows.map((row) => `
      <tr>
        <td style="padding:9px;border-bottom:1px solid #e8e1d2"><b>${escapeHtml(row.equipe)}</b><br><span style="color:#888;font-size:11px">${row.diasLancados}/7 dias com lançamento${row.temLancamentoSemanal ? "" : " · Sem lançamento semanal"}</span></td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(row.pre)}</td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(row.mesas)}</td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(row.fechamentos)}</td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(row.assinaturas)}</td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmtPercent(row.comparecimento)}</td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmtPercent(row.fechamento)}</td>
      </tr>`).join("");

    const weeklyRows = rows.map((row) => `
      <tr>
        <td style="padding:9px;border-bottom:1px solid #e8e1d2"><b>${escapeHtml(row.equipe)}</b></td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(row.aprovadosCompra)}</td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(row.aprovadoSemCondicao)}</td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(row.reprovados)}</td>
      </tr>`).join("");

    const distratoHtml = distratos.length
      ? `<ul>${distratos.map((item) => `<li><b>${escapeHtml(item.equipe || "Equipe não informada")}</b> — ${escapeHtml(item.nome)} (${brDate(item.data)})</li>`).join("")}</ul>`
      : "<p>Nenhum distrato registrado no período.</p>";
    const weekDays: string[] = [];
    const cursor = new Date(start + "T00:00:00Z");
    const lastDay = new Date(end + "T00:00:00Z");
    while (cursor <= lastDay) {
      weekDays.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    const dailyPendingByTeam = TEAMS.map((equipe) => {
      const missingDays = weekDays.filter((day) =>
        !daily.some((row) => row.equipe === equipe && row.data === day)
      );
      return { equipe, missingDays };
    });
    const noWeekly = rows.filter((row) => !row.temLancamentoSemanal).map((row) => row.equipe);
    const comparecimentoTotal = percent(totals.fechamentos, totals.mesas);
    const fechamentoTotal = percent(totals.assinaturas, totals.fechamentos);

    const html = `
      <div style="font-family:Arial,sans-serif;color:#222;max-width:1000px;margin:auto">
        <div style="background:#111;color:#e3c574;padding:24px 26px;border-radius:12px 12px 0 0">
          <div style="font-size:12px;letter-spacing:2px">KERBER IMÓVEIS</div>
          <h1 style="font-size:23px;margin:8px 0 0;color:#fff">Relatório semanal</h1>
          <p style="margin:8px 0 0;color:#e3c574">${brDate(start)} a ${brDate(end)} · Semana encerrada às 23h59 de domingo</p>
        </div>
        <div style="padding:22px;border:1px solid #e8e1d2;border-top:0;border-radius:0 0 12px 12px">
          <h2 style="font-size:17px">Resumo geral da semana</h2>
          <table style="width:100%;border-collapse:collapse;margin-bottom:20px">
            <tr style="background:#f6f1e6">
              <th style="padding:10px;text-align:left">Pré-Cadastros</th><th style="padding:10px;text-align:left">Mesas</th><th style="padding:10px;text-align:left">Fechamentos</th><th style="padding:10px;text-align:left">Assinaturas</th>
            </tr>
            <tr>
              <td style="padding:12px;font-size:20px;font-weight:bold">${fmt(totals.pre)}</td><td style="padding:12px;font-size:20px;font-weight:bold">${fmt(totals.mesas)}</td><td style="padding:12px;font-size:20px;font-weight:bold">${fmt(totals.fechamentos)}</td><td style="padding:12px;font-size:20px;font-weight:bold">${fmt(totals.assinaturas)}</td>
            </tr>
          </table>
          <p><b>Comparecimento em mesa:</b> ${fmtPercent(comparecimentoTotal)} &nbsp; | &nbsp; <b>Fechamento em mesa:</b> ${fmtPercent(fechamentoTotal)}</p>
          <h2 style="font-size:17px;margin-top:24px">Desempenho diário acumulado por equipe</h2>
          <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">
            <thead><tr style="background:#f6f1e6"><th style="padding:9px;text-align:left">Equipe</th><th style="padding:9px;text-align:right">Pré-Cad.</th><th style="padding:9px;text-align:right">Mesas</th><th style="padding:9px;text-align:right">Fech.</th><th style="padding:9px;text-align:right">Assin.</th><th style="padding:9px;text-align:right">Comparec.</th><th style="padding:9px;text-align:right">Fech. mesa</th></tr></thead>
            <tbody>${teamRows}</tbody>
          </table></div>
          <h2 style="font-size:17px;margin-top:24px">Indicadores semanais por equipe</h2>
          <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">
            <thead><tr style="background:#f6f1e6"><th style="padding:9px;text-align:left">Equipe</th><th style="padding:9px;text-align:right">Aprovados Compra</th><th style="padding:9px;text-align:right">Aprovado sem Condição</th><th style="padding:9px;text-align:right">Reprovados</th></tr></thead>
            <tbody>${weeklyRows}</tbody>
          </table></div>
          <h2 style="font-size:17px;margin-top:24px">Destaques da semana</h2>
          <ul>${leaderHtml || "<li>Sem resultados para destacar nesta semana.</li>"}</ul>
          <h2 style="font-size:17px;margin-top:24px">Distratos (${distratos.length})</h2>
          ${distratoHtml}
          <h2 style="font-size:17px;margin-top:24px">Lançamentos pendentes</h2>
          <p><b>Sem lançamento diário — dias pendentes por equipe:</b></p>
          <ul>${dailyPendingByTeam.map((item) => "<li><b>" + escapeHtml(item.equipe) + ":</b> " + (item.missingDays.length ? item.missingDays.map(brDate).join(", ") : "Nenhum dia pendente.") + "</li>").join("")}</ul>
          <p><b>Sem lançamento semanal:</b> ${noWeekly.length ? noWeekly.map(escapeHtml).join(", ") : "Todas as equipes lançaram os indicadores semanais."}</p>
          <p style="color:#888;font-size:11px;margin-top:28px">Relatório automático do Dashboard Kerber Imóveis.</p>
        </div>
      </div>`;

    const textBody = [
      `KERBER IMÓVEIS — Relatório semanal ${brDate(start)} a ${brDate(end)}`,
      "Período encerrado domingo às 23h59 (horário de Brasília).",
      "",
      `Totais: Pré-Cadastros ${totals.pre}; Mesas ${totals.mesas}; Fechamentos ${totals.fechamentos}; Assinaturas ${totals.assinaturas}.`,
      `Comparecimento em mesa: ${fmtPercent(comparecimentoTotal)}; Fechamento em mesa: ${fmtPercent(fechamentoTotal)}.`,
      "",
      ...rows.map((row) => `${row.equipe}: Pré-Cadastros ${row.pre}; Mesas ${row.mesas}; Fechamentos ${row.fechamentos}; Assinaturas ${row.assinaturas}; Aprovados Compra ${row.aprovadosCompra}; Aprovado sem Condição ${row.aprovadoSemCondicao}; Reprovados ${row.reprovados}.`),
      "",
      `Distratos (${distratos.length}):`,
      ...(distratos.length ? distratos.map((item) => `${item.equipe || "Equipe não informada"} — ${item.nome} (${brDate(item.data)})`) : ["Nenhum distrato registrado."]),
      "",
      "Dias sem lançamento diário por equipe:",
      ...dailyPendingByTeam.map((item) => item.equipe + ": " + (item.missingDays.length ? item.missingDays.map(brDate).join(", ") : "Nenhum dia pendente.")),
      "Sem lançamento semanal: " + (noWeekly.length ? noWeekly.join(", ") : "Nenhuma."),
    ].join("\n");

    const port = Number(Deno.env.get("SMTP_PORT"));
    const transporter = nodemailer.createTransport({
      host: Deno.env.get("SMTP_HOST"),
      port,
      secure: port === 465,
      auth: { user: Deno.env.get("SMTP_USER"), pass: Deno.env.get("SMTP_PASS") },
    });
    const info = await transporter.sendMail({
      from: Deno.env.get("SMTP_FROM"),
      to: Deno.env.get("REPORT_TO"),
      subject: `Kerber Imóveis | Relatório semanal — ${brDate(start)} a ${brDate(end)}`,
      text: textBody,
      html,
    });

    return new Response(JSON.stringify({
      success: true, start, end, timeZone: TIME_ZONE, messageId: info.messageId,
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Falha no relatório semanal:", error);
    return new Response(JSON.stringify({
      error: error instanceof Error ? error.message : "Erro desconhecido",
    }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
