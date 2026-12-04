import { Context } from "@netlify/edge-functions";
import { Client, Databases } from "https://deno.land/x/appwrite/mod.ts";
import { esc } from "./lib/html.ts";

export default async (request: Request, context: Context) => {
  const url = new URL(request.url);

  const eventMatch = url.pathname.match(/^\/events\/([a-zA-Z0-9]{20})$/);
  if (!eventMatch) return context.next();

  const rowId = eventMatch[1];

  const ENDPOINT = Netlify.env.get("VITE_APPWRITE_ENDPOINT");
  const PROJECT_ID = Netlify.env.get("VITE_APPWRITE_PROJECT_ID");
  const DATABASE_ID = Netlify.env.get("VITE_APPWRITE_DATABASE_ID");
  const TEAM_NAME = Netlify.env.get("VITE_TEAM_NAME");
  const TABLE_ID = "events";

  if (!ENDPOINT || !PROJECT_ID || !DATABASE_ID) {
    return context.next();
  }

  try {
    const client = new Client();
    client.setEndpoint(ENDPOINT).setProject(PROJECT_ID);

    const databases = new Databases(client);

    const event = await databases.getDocument(DATABASE_ID, TABLE_ID, rowId);

    const originalResponse = await context.next();
    const html = await originalResponse.text();

    const title = esc(`${TEAM_NAME?.toUpperCase()} · ${event.title.toUpperCase()}`);
    const description = esc(`★★★★★ · ${event.location} · ${new Date(event.date).toLocaleDateString('pt-BR')} às ${event.startTime}h`);
    const image = esc(event.thumbnail);

    const metaTags = `
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:image" content="${image}" />
  <meta property="og:image:secure_url" content="${image}" />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:alt" content="${title}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:url" content="${request.url}" />
  <meta property="og:type" content="website" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${description}" />
  <meta name="twitter:image" content="${image}" />
    `;

    const newHtml = html
      .replace(/<title>.*?<\/title>/g, "")
      .replace(/<meta property="og:.*?" \/>/g, "")
      .replace(/<meta name="twitter:.*?" \/>/g, "")
      .replace(/<meta name="description" content=".*?" \/>/g, "");

    const customHtml = newHtml.replace("</head>", `${metaTags}</head>`);

    return new Response(customHtml, {
      headers: { "content-type": "text/html; charset=UTF-8" },
    });
  } catch (error) {
    console.error("Erro na Edge Function:", error);
    return context.next(); // fallback correto, nunca undefined
  }
};

export const config = { path: "/events/*" };