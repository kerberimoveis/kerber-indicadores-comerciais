import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const TEAMS = ["CANOAS", "POA", "POA ZS", "VIAMÃO"] as const;
const TIME_ZONE = "America/Sao_Paulo";

function localDateISO(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function previousLocalDay(): string {
  const [year, month, day] = localDateISO(new Date()).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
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

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const expectedSecret = Deno.env.get("CRON_SECRET");
  if (!expectedSecret || req.headers.get("x-cron-secret") !== expectedSecret) {
    return new Response("Unauthorized", { status: 401 });
  }

  const required = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM", "REPORT_TO"];
  const missing = required.filter((key) => !Deno.env.get(key));
  if (missing.length) {
    return new Response(JSON.stringify({ error: "Missing environment secrets", missing }), {
      status: 500, headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const reportDate = previousLocalDay();
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const [{ data: indicators, error: indicatorsError }, { data: distratos, error: distratosError }] = await Promise.all([
      supabase.from("indicadores_diarios")
        .select("equipe,pre_cadastros,mesas_marcadas,fechamentos,assinaturas")
        .eq("data", reportDate),
      supabase.from("distratos")
        .select("nome,equipe,data")
        .eq("data", reportDate)
        .order("equipe", { ascending: true })
        .order("nome", { ascending: true }),
    ]);

    if (indicatorsError) throw new Error("Erro ao consultar indicadores: " + indicatorsError.message);
    if (distratosError) throw new Error("Erro ao consultar distratos: " + distratosError.message);

    const rows = TEAMS.map((equipe) => {
      const row = (indicators ?? []).find((item) => item.equipe === equipe);
      return {
        equipe,
        lancou: Boolean(row),
        pre: Number(row?.pre_cadastros ?? 0),
        mesas: Number(row?.mesas_marcadas ?? 0),
        fechamentos: Number(row?.fechamentos ?? 0),
        assinaturas: Number(row?.assinaturas ?? 0),
      };
    });

    const totals = rows.reduce((sum, row) => ({
      pre: sum.pre + row.pre,
      mesas: sum.mesas + row.mesas,
      fechamentos: sum.fechamentos + row.fechamentos,
      assinaturas: sum.assinaturas + row.assinaturas,
    }), { pre: 0, mesas: 0, fechamentos: 0, assinaturas: 0 });

    const noLaunch = rows.filter((row) => !row.lancou).map((row) => row.equipe);
    const distratoRows = distratos ?? [];
    const fmt = (value: number) => value.toLocaleString("pt-BR");
    const teamTable = rows.map((row) => `
      <tr>
        <td style="padding:10px;border-bottom:1px solid #e8e1d2"><b>${escapeHtml(row.equipe)}</b>${row.lancou ? "" : ' <span style="color:#a66">— Sem lançamento</span>'}</td>
        <td style="padding:10px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(row.pre)}</td>
        <td style="padding:10px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(row.mesas)}</td>
        <td style="padding:10px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(row.fechamentos)}</td>
        <td style="padding:10px;text-align:right;border-bottom:1px solid #e8e1d2">${fmt(row.assinaturas)}</td>
      </tr>`).join("");

    const distratoList = distratoRows.length
      ? `<ul>${distratoRows.map((item) => `<li><b>${escapeHtml(item.equipe || "Equipe não informada")}</b> — ${escapeHtml(item.nome)}</li>`).join("")}</ul>`
      : "<p>Nenhum distrato registrado nesta data.</p>";

    const html = `
      <div style="font-family:Arial,sans-serif;color:#222;max-width:850px;margin:auto">
        <div style="background:#111;color:#e3c574;padding:22px 26px;border-radius:12px 12px 0 0">
          <div style="font-size:12px;letter-spacing:2px">KERBER IMÓVEIS</div>
          <h1 style="font-size:22px;margin:8px 0 0;color:#fff">Relatório diário — ${brDate(reportDate)}</h1>
        </div>
        <div style="padding:22px;border:1px solid #e8e1d2;border-top:0;border-radius:0 0 12px 12px">
          <h2 style="font-size:17px">Indicadores gerais</h2>
          <table style="width:100%;border-collapse:collapse;margin-bottom:22px">
            <tr style="background:#f6f1e6">
              <th style="padding:10px;text-align:left">Pré-Cadastros</th><th style="padding:10px;text-align:left">Mesas Marcadas</th><th style="padding:10px;text-align:left">Fechamentos</th><th style="padding:10px;text-align:left">Assinaturas</th>
            </tr>
            <tr><td style="padding:12px;font-size:20px;font-weight:bold">${fmt(totals.pre)}</td><td style="padding:12px;font-size:20px;font-weight:bold">${fmt(totals.mesas)}</td><td style="padding:12px;font-size:20px;font-weight:bold">${fmt(totals.fechamentos)}</td><td style="padding:12px;font-size:20px;font-weight:bold">${fmt(totals.assinaturas)}</td></tr>
          </table>
          <h2 style="font-size:17px">Resultados por equipe</h2>
          <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">
            <thead><tr style="background:#f6f1e6"><th style="padding:10px;text-align:left">Equipe</th><th style="padding:10px;text-align:right">Pré-Cadastros</th><th style="padding:10px;text-align:right">Mesas</th><th style="padding:10px;text-align:right">Fechamentos</th><th style="padding:10px;text-align:right">Assinaturas</th></tr></thead>
            <tbody>${teamTable}</tbody>
          </table></div>
          <h2 style="font-size:17px;margin-top:24px">Distratos do dia (${distratoRows.length})</h2>
          ${distratoList}
          <h2 style="font-size:17px;margin-top:24px">Equipes sem lançamento</h2>
          <p>${noLaunch.length ? noLaunch.map(escapeHtml).join(", ") : "Todas as equipes realizaram lançamento."}</p>
          <p style="color:#888;font-size:11px;margin-top:28px">Relatório automático do Dashboard Kerber Imóveis.</p>
        </div>
      </div>`;

    const textBody = [
      `KERBER IMÓVEIS — Relatório diário de ${brDate(reportDate)}`,
      "",
      `Totais: Pré-Cadastros ${totals.pre}; Mesas ${totals.mesas}; Fechamentos ${totals.fechamentos}; Assinaturas ${totals.assinaturas}.`,
      "",
      ...rows.map((row) => `${row.equipe}${row.lancou ? "" : " (SEM LANÇAMENTO)"}: Pré-Cadastros ${row.pre}; Mesas ${row.mesas}; Fechamentos ${row.fechamentos}; Assinaturas ${row.assinaturas}.`),
      "",
      "Distratos:",
      ...(distratoRows.length ? distratoRows.map((item) => `${item.equipe || "Equipe não informada"} — ${item.nome}`) : ["Nenhum distrato registrado."]),
      "",
      "Equipes sem lançamento: " + (noLaunch.length ? noLaunch.join(", ") : "Nenhuma."),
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
      subject: `Kerber Imóveis | Relatório diário — ${brDate(reportDate)}`,
      text: textBody,
      html,
    });

    return new Response(JSON.stringify({ success: true, date: reportDate, messageId: info.messageId }), {
      status: 200, headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Falha no relatório diário:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Erro desconhecido" }), {
      status: 500, headers: { "Content-Type": "application/json" },
    });
  }
});
