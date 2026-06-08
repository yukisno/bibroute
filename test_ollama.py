import urllib.request
import json

url = "http://localhost:11434/api/generate"
data = {
    "model": "qwen3.5:4b",
    "prompt": """You are an expert academic researcher.
Analyze the following academic papers and group them into 3 to 5 distinct research themes (clusters).
For each cluster, provide a short, highly descriptive label (max 3-4 words) and a brief reasoning.
Output your response strictly in the following JSON format as a JSON array:
[
  { "clusterId": "cluster_1", "suggestedLabel": "Label Name", "reasoning": "Why these papers form a cluster" }
]

Papers:
[1] Title: Attention Is All You Need
Keywords: Transformer, Attention, Deep Learning
Abstract: The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder...""",
    "stream": False,
    "format": "json"
}

req = urllib.request.Request(url, data=json.dumps(data).encode('utf-8'), headers={'Content-Type': 'application/json'})
try:
    with urllib.request.urlopen(req) as response:
        result = json.loads(response.read().decode())
        print("--- RESPONSE STRING ---")
        print(repr(result.get('response', '')))
        print("--- PARSE TEST ---")
        try:
            parsed = json.loads(result.get('response', ''))
            print("Successfully parsed JSON.")
        except Exception as e:
            print(f"Failed to parse JSON: {e}")
except Exception as e:
    print(f"HTTP Error: {e}")
