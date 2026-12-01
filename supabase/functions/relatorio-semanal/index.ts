import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const TEAMS = ["CANOAS", "POA", "POA ZS", "VIAMÃO"] as const;
const TIME_ZONE = "America/Sao_Paulo";

function localDateISO(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function previousWeek(): { start: string; end: string } {
  const [year, month, day] = localDateISO(new Date()).split("-").map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));
  const daysSinceMonday = (today.getUTCDay() + 6) % 7;
  const mondayThisWeek = new Date(today);
  mondayThisWeek.setUTCDate(today.getUTCDate() - daysSinceMonday);
  const mondayLastWeek = new Date(mondayThisWeek);
  mondayLastWeek.setUTCDate(mondayThisWeek.getUTCDate() - 7);
  const sundayLastWeek = new Date(mondayLastWeek);
  sundayLastWeek.setUTCDate(mondayLastWeek.getUTCDate() + 6);
  return { start: mondayLastWeek.toISOString().slice(0, 10), end: sundayLastWeek.toISOString().slice(0, 10) };
}
function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]!);
}
function brDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}
function percent(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator * 100 : null;
}
function pct(value: number | null): string {
  return value === null ? "—" : value.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const expectedSecret = Deno.env.get("CRON_SECRET");
  if (!expectedSecret || req.headers.get("x-cron-secret") !== expectedSecret) {
    return new Response("Unauthorized", { status: 401 });
  }
  const required = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM", "REPORT_TO"];
  const missing = required.filter((key) => !Deno.env.get(key));
  if (missing.length) return new Response(JSON.stringify({ error: "Missing environment secrets", missing }), {
    status: 500, headers: { "Content-Type": "application/json" },
  });

  try {
    const { start, end } = previousWeek();
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const [{ data: daily, error: dailyError }, { data: weekly, error: weeklyError }, { data: distratos, error: distratosError }] = await Promise.all([
      supabase.from("indicadores_diarios").select("equipe,data,pre_cadastros,mesas_marcadas,fechamentos,assinaturas").gte("data", start).lte("data", end),
      supabase.from("indicadores_semanais").select("equipe,semana_inicio,aprovados_compra,aprovado_sem_condicao,reprovados").eq("semana_inicio", start),
      supabase.from("distratos").select("nome,equipe,data").gte("data", start).lte("data", end).order("equipe", { ascending: true }).order("nome", { ascending: true }),
    ]);
    if (dailyError) throw new Error("Erro ao consultar indicadores diários: " + dailyError.message);
    if (weeklyError) throw new Error("Erro ao consultar indicadores semanais: " + weeklyError.message);
    if (distratosError) throw new Error("Erro ao consultar distratos: " + distratosError.message);

    const rows = TEAMS.map((equipe) => {
      const records = (daily ?? []).filter((item) => item.equipe === equipe);
      const week = (weekly ?? []).find((item) => item.equipe === equipe);
      const sum = (key: "pre_cadastros" | "mesas_marcadas" | "fechamentos" | "assinaturas") =>
        records.reduce((total, item) => total + Number(item[key] ?? 0), 0);
      const pre = sum("pre_cadastros"), mesas = sum("mesas_marcadas"), fechamentos = sum("fechamentos"), assinaturas = sum("assinaturas");
      return {
        equipe, lancou: records.length > 0, lancouSemana: Boolean(week), diasLancados: records.length,
        pre, mesas, fechamentos, assinaturas,
        aprovadosCompra: Number(week?.aprovados_compra ?? 0),
        aprovadoSemCondicao: Number(week?.aprovado_sem_condicao ?? 0),
        reprovados: Number(week?.reprovados ?? 0),
        comparecimento: percent(fechamentos, mesas),
        fechamento: percent(assinaturas, fechamentos),
      };
    });
    const totals = rows.reduce((s, r) => ({
      pre: s.pre + r.pre, mesas: s.mesas + r.mesas, fechamentos: s.fechamentos + r.fechamentos,
      assinaturas: s.assinaturas + r.assinaturas, aprovadosCompra: s.aprovadosCompra + r.aprovadosCompra,
      aprovadoSemCondicao: s.aprovadoSemCondicao + r.aprovadoSemCondicao, reprovados: s.reprovados + r.reprovados,
    }), { pre: 0, mesas: 0, fechamentos: 0, assinaturas: 0, aprovadosCompra: 0, aprovadoSemCondicao: 0, reprovados: 0 });
    const fmt = (v: number) => v.toLocaleString("pt-BR");
    const totalComparecimento = percent(totals.fechamentos, totals.mesas);
    const totalFechamento = percent(totals.assinaturas, totals.fechamentos);
    const noDaily = rows.filter((r) => !r.lancou).map((r) => r.equipe);
    const noWeekly = rows.filter((r) => !r.lancouSemana).map((r) => r.equipe);
    const distratoRows = distratos ?? [];

    const metricLeaders = [
      ["Pré-Cadastros", "pre"], ["Mesas Marcadas", "mesas"], ["Fechamentos", "fechamentos"],
      ["Assinaturas", "assinaturas"], ["Aprovados Compra", "aprovadosCompra"],
    ] as const;
    const leaders = metricLeaders.map(([label, key]) => {
      const max = Math.max(...rows.map((r) => r[key]));
      const winners = max > 0 ? rows.filter((r) => r[key] === max).map((r) => r.equipe) : [];
      return winners.length ? `<li><b>${label}:</b> ${winners.map(escapeHtml).join(", ")} (${fmt(max)})</li>` : "";
    }).filter(Boolean).join("");
    const teamRows = rows.map((r) => `
      <tr>
        <td style="padding:9px;border-bottom:1px solid #e8e1d2"><b>${escapeHtml(r.equipe)}</b><br><span style="color:#888;font-size:11px">${r.diasLancados}/7 dias com lançamento${r.lancouSemana ? "" : " · Sem lançamento semanal"}</span></td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(r.pre)}</td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(r.mesas)}</td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(r.fechamentos)}</td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(r.assinaturas)}</td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${pct(r.comparecimento)}</td>
        <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${pct(r.fechamento)}</td>
      </tr>`).join("");
    const weeklyRows = rows.map((r) => `
      <tr><td style="padding:9px;border-bottom:1px solid #e8e1d2"><b>${escapeHtml(r.equipe)}</b></td>
      <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(r.aprovadosCompra)}</td>
      <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(r.aprovadoSemCondicao)}</td>
      <td style="padding:9px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(r.reprovados)}</td></tr>`).join("");
    const distratoList = distratoRows.length
      ? `<ul>${distratoRows.map((d) => `<li><b>${escapeHtml(d.equipe || "Equipe não informada")}</b> — ${escapeHtml(d.nome)} (${brDate(d.data)})</li>`).join("")}</ul>`
      : "<p>Nenhum distrato registrado no período.</p>";

    const html = `
      <div style="font-family:Arial,sans-serif;color:#222;max-width:1000px;margin:auto">
        <div style="background:#111;color:#e3c574;padding:24px 26px;border-radius:12px 12px 0 0">
          <div style="font-size:12px;letter-spacing:2px">KERBER IMÓVEIS</div>
          <h1 style="font-size:23px;margin:8px 0 0;color:#fff">Relatório semanal</h1>
          <p style="margin:8px 0 0;color:#e3c574">${brDate(start)} a ${brDate(end)}</p>
        </div>
        <div style="padding:22px;border:1px solid #e8e1d2;border-top:0;border-radius:0 0 12px 12px">
          <h2 style="font-size:17px">Resumo geral da semana</h2>
          <table style="width:100%;border-collapse:collapse;margin-bottom:20px"><tr style="background:#f6f1e6">
            <th style="padding:10px;text-align:left">Pré-Cadastros</th><th style="padding:10px;text-align:left">Mesas</th><th style="padding:10px;text-align:left">Fechamentos</th><th style="padding:10px;text-align:left">Assinaturas</th></tr>
            <tr><td style="padding:12px;font-size:20px;font-weight:bold">${fmt(totals.pre)}</td><td style="padding:12px;font-size:20px;font-weight:bold">${fmt(totals.mesas)}</td><td style="padding:12px;font-size:20px;font-weight:bold">${fmt(totals.fechamentos)}</td><td style="padding:12px;font-size:20px;font-weight:bold">${fmt(totals.assinaturas)}</td></tr>
          </table>
          <p><b>Comparecimento em mesa:</b> ${pct(totalComparecimento)} &nbsp; | &nbsp; <b>Fechamento em mesa:</b> ${pct(totalFechamento)}</p>
          <h2 style="font-size:17px;margin-top:24px">Desempenho diário acumulado por equipe</h2>
          <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">
            <thead><tr style="background:#f6f1e6"><th style="padding:9px;text-align:left">Equipe</th><th style="padding:9px;text-align:right">Pré-Cad.</th><th style="padding:9px;text-align:right">Mesas</th><th style="padding:9px;text-align:right">Fech.</th><th style="padding:9px;text-align:right">Assin.</th><th style="padding:9px;text-align:right">Comparec.</th><th style="padding:9px;text-align:right">Fech. mesa</th></tr></thead>
            <tbody>${teamRows}</tbody>
          </table></div>
          <h2 style="font-size:17px;margin-top:24px">Indicadores semanais por equipe</h2>
          <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">
            <thead><tr style="background:#f6f1e6"><th style="padding:9px;text-align:left">Equipe</th><th style="padding:9px;text-align:right">Aprovados Compra</th><th style="padding:9px;text-align:right">Aprovado sem Condição</th><th style="padding:9px;text-align:right">Reprovados</th></tr></thead><tbody>${weeklyRows}</tbody>
          </table></div>
          <h2 style="font-size:17px;margin-top:24px">Destaques da semana</h2>
          <ul>${leaders || "<li>Sem resultados para destacar nesta semana.</li>"}</ul>
          <h2 style="font-size:17px;margin-top:24px">Distratos (${distratoRows.length})</h2>${distratoList}
          <h2 style="font-size:17px;margin-top:24px">Lançamentos pendentes</h2>
          <p><b>Sem lançamento diário:</b> ${noDaily.length ? noDaily.map(escapeHtml).join(", ") : "Todas as equipes lançaram ao menos um dia."}</p>
          <p><b>Sem lançamento semanal:</b> ${noWeekly.length ? noWeekly.map(escapeHtml).join(", ") : "Todas as equipes lançaram os indicadores semanais."}</p>
          <p style="color:#888;font-size:11px;margin-top:28px">Relatório automático do Dashboard Kerber Imóveis.</p>
        </div>
      </div>`;
    const textBody = [
      `KERBER IMÓVEIS — Relatório semanal ${brDate(start)} a ${brDate(end)}`, "",
      `Totais: Pré-Cadastros ${totals.pre}; Mesas ${totals.mesas}; Fechamentos ${totals.fechamentos}; Assinaturas ${totals.assinaturas}.`,
      `Comparecimento em mesa: ${pct(totalComparecimento)}; Fechamento em mesa: ${pct(totalFechamento)}.`, "",
      ...rows.map((r) => `${r.equipe}: Pré-Cadastros ${r.pre}; Mesas ${r.mesas}; Fechamentos ${r.fechamentos}; Assinaturas ${r.assinaturas}; Aprovados Compra ${r.aprovadosCompra}; Aprovado sem Condição ${r.aprovadoSemCondicao}; Reprovados ${r.reprovados}.`),
      "", `Distratos (${distratoRows.length}):`,
      ...(distratoRows.length ? distratoRows.map((d) => `${d.equipe || "Equipe não informada"} — ${d.nome} (${brDate(d.data)})`) : ["Nenhum distrato registrado."]),
      "", "Sem lançamento diário: " + (noDaily.length ? noDaily.join(", ") : "Nenhuma."),
      "Sem lançamento semanal: " + (noWeekly.length ? noWeekly.join(", ") : "Nenhuma."),
    ].join("\n");

    const port = Number(Deno.env.get("SMTP_PORT"));
    const transporter = nodemailer.createTransport({
      host: Deno.env.get("SMTP_HOST"), port, secure: port === 465,
      auth: { user: Deno.env.get("SMTP_USER"), pass: Deno.env.get("SMTP_PASS") },
    });
    const info = await transporter.sendMail({
      from: Deno.env.get("SMTP_FROM"), to: Deno.env.get("REPORT_TO"),
      subject: `Kerber Imóveis | Relatório semanal — ${brDate(start)} a ${brDate(end)}`,
      text: textBody, html,
    });
    return new Response(JSON.stringify({ success: true, start, end, messageId: info.messageId }), {
      status: 200, headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Falha no relatório semanal:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Erro desconhecido" }), {
      status: 500, headers: { "Content-Type": "application/json" },
    });
  }
});
