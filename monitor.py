import http.server
import urllib.request
import urllib.error
import json
import socketserver

PORT = 12345
TARGET_URL = "http://localhost:1234/v1/chat/completions"

class ProxyHTTPRequestHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # Suppress standard HTTP request logging in the terminal
        pass

    def do_OPTIONS(self):
        # Handle CORS pre-flight requests from the Chrome Extension
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.end_headers()

    def do_POST(self):
        # 1. Read incoming request body from the extension
        content_length = int(self.headers['Content-Length'])
        req_body = self.rfile.read(content_length)
        
        # 2. Parse request to print in the terminal
        try:
            req_json = json.loads(req_body.decode('utf-8'))
            messages = req_json.get('messages', [])
            prompt = messages[-1].get('content', '') if messages else ''
            
            print("\n" + "="*80)
            print("[INCOMING REQUEST] RECEIVED QUIZ SOLVER REQUEST")
            print("="*80)
            print(prompt)
            print("-" * 80)
            print("Thinking... calling local LM Studio model...")
        except Exception as e:
            print(f"Error parsing incoming request: {e}")

        # 3. Forward request to LM Studio
        req = urllib.request.Request(
            TARGET_URL,
            data=req_body,
            headers={
                'Content-Type': 'application/json',
                'Authorization': self.headers.get('Authorization', '')
            },
            method='POST'
        )
        
        try:
            with urllib.request.urlopen(req) as response:
                res_body = response.read()
                res_status = response.status
                
                # 4. Print response from the local model
                try:
                    res_json = json.loads(res_body.decode('utf-8'))
                    choices = res_json.get('choices', [])
                    reply_text = choices[0].get('message', {}).get('content', '') if choices else ''
                    
                    print("\n" + "="*80)
                    print("[RESPONSE] LOCAL MODEL RESPONSE (SOLVED ANSWER)")
                    print("="*80)
                    # Pretty print the JSON returned by the model
                    try:
                        parsed_reply = json.loads(reply_text.strip())
                        print(json.dumps(parsed_reply, indent=2))
                    except:
                        # Fallback if reply is not strictly JSON
                        print(reply_text)
                    print("="*80 + "\n")
                    print("Waiting for next request...")
                except Exception as e:
                    print(f"Error parsing model response content: {e}")
                    
                # 5. Send response back to the Chrome Extension
                self.send_response(res_status)
                self.send_header('Access-Control-Allow-Origin', '*')
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(res_body)
                
        except urllib.error.HTTPError as e:
            error_body = e.read()
            print(f"[ERROR] Local LM Studio returned error status {e.code}: {error_body.decode('utf-8')}")
            self.send_response(e.code)
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(error_body)
        except Exception as e:
            print(f"[ERROR] Connection error: Could not reach LM Studio on {TARGET_URL}. {e}")
            self.send_response(500)
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps({"error": str(e)}).encode('utf-8'))

    def do_GET(self):
        # Direct check page
        self.send_response(200)
        self.send_header('Content-Type', 'text/plain')
        self.end_headers()
        self.wfile.write(b"Quiz Solver Local Monitor Proxy is running!")

if __name__ == '__main__':
    socketserver.TCPServer.allow_reuse_address = True
    print("\n" + "="*80)
    print("      QUIZ SOLVER LOCAL MONITOR PROXY (ASCII MODE)")
    print("="*80)
    
    # Pre-flight check: see if LM Studio is running on default port 1234
    print("Testing connection to LM Studio...")
    try:
        with urllib.request.urlopen("http://localhost:1234/v1/models", timeout=2) as conn:
            models_data = json.loads(conn.read().decode('utf-8'))
            models = [m.get('id') for m in models_data.get('data', [])]
            print(f"[OK] LM Studio server is online! Loaded models: {models}")
    except Exception as e:
        print("[WARN] LM Studio server is NOT reachable on http://localhost:1234.")
        print("       Please start LM Studio, load your model, and enable the Local Server (port 1234).")
    
    print(f"\n[INFO] Monitor Proxy Server running on http://localhost:{PORT}")
    print(f"[INFO] Enter this URL in your Extension Settings: http://localhost:{PORT}")
    print("Waiting for scanning action...")
    print("="*80 + "\n")
    
    with socketserver.TCPServer(("", PORT), ProxyHTTPRequestHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down monitor proxy server.")
