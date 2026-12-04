import fs from 'fs';

const localEndpoint = "http://localhost:8090/v1";
const localProjectId = process.env.VITE_APPWRITE_PROJECT_ID;
const localDatabaseId = process.env.VITE_APPWRITE_DATABASE_ID;

const apiKey = process.env.APPWRITE_LOCAL_API_KEY; // chave só via ambiente, nunca no código

async function testLocalWithApiKey() {
  try {
    const res = await fetch(`${localEndpoint}/databases/${localDatabaseId}/collections`, {
      headers: {
        'X-Appwrite-Project': localProjectId,
        'X-Appwrite-Key': apiKey,
      }
    });
    const data = await res.json();
    console.log("Local Collections Status (with API Key on http://localhost:8090/v1):", res.status);
    if (res.status === 200) {
      console.log(`Found ${data.total} collections in Local Database:`);
      data.collections.forEach(c => console.log(` - ${c.name} (${c.$id})`));
    } else {
      console.error("Local Error:", data);
    }
  } catch (err) {
    console.error("Fetch Local Error:", err);
  }
}

testLocalWithApiKey();
