const http = require('http');

const data = JSON.stringify({
    model: "qwen3.5:4b",
    prompt: `You are an expert academic researcher.
Analyze the following academic papers and group them into 3 to 5 distinct research themes (clusters).
For each cluster, provide a short, highly descriptive label (max 3-4 words) and a brief reasoning.
Output your response strictly in the following JSON format as a JSON array:
[
  { "clusterId": "cluster_1", "suggestedLabel": "Label Name", "reasoning": "Why these papers form a cluster" }
]

Papers:
[1] Title: Attention Is All You Need`,
    stream: false,
    format: "json"
});

const options = {
    hostname: 'localhost',
    port: 11434,
    path: '/api/generate',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length
    }
};

const req = http.request(options, (res) => {
    let body = '';
    res.on('data', (chunk) => { body += chunk; });
    res.on('end', () => {
        try {
            const result = JSON.parse(body);
            console.log("--- RESPONSE STRING ---");
            console.log(result.response);
            console.log("--- PARSE TEST ---");
            JSON.parse(result.response);
            console.log("Successfully parsed JSON.");
        } catch (e) {
            console.error("Parse Error:", e.message);
            console.log("Raw body was:", body);
        }
    });
});

req.on('error', (e) => {
    console.error(`Problem with request: ${e.message}`);
});

req.write(data);
req.end();
