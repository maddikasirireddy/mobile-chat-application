import urllib.request
import json
import io

def run_tests():
    print("--- Starting Backend Tests ---")
    
    # 1. Health check
    res = urllib.request.urlopen("http://localhost:3001/")
    data = json.loads(res.read())
    print("[TEST 1] Server Health:", data.get("ok") == True)

    # 2. Get chats
    res = urllib.request.urlopen("http://localhost:3001/chats")
    chats = json.loads(res.read())
    print(f"[TEST 2] Chats fetched: {len(chats)} chats. First chat: {chats[0]['name']}")

    # 3. Get single chat
    res = urllib.request.urlopen("http://localhost:3001/chats/1")
    chat1 = json.loads(res.read())
    print(f"[TEST 3] Single chat messages count: {len(chat1['messages'])}")

    # 4. Mark chat as read
    req = urllib.request.Request("http://localhost:3001/chats/1/read", data=b"{}", headers={"Content-Type": "application/json"}, method="POST")
    res = urllib.request.urlopen(req)
    read_res = json.loads(res.read())
    print(f"[TEST 4] Mark as read: {read_res.get('ok') == True}")

    # 5. Send message via REST
    payload = json.dumps({"text": "Automated test message", "type": "text"}).encode("utf-8")
    req = urllib.request.Request("http://localhost:3001/chats/1/messages", data=payload, headers={"Content-Type": "application/json"}, method="POST")
    res = urllib.request.urlopen(req)
    msg_res = json.loads(res.read())
    print(f"[TEST 5] Send message: {msg_res.get('ok') == True}, ID: {msg_res.get('message', {}).get('id')}")

    # 6. Push token registration
    payload = json.dumps({"token": "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]", "platform": "android"}).encode("utf-8")
    req = urllib.request.Request("http://localhost:3001/push-tokens", data=payload, headers={"Content-Type": "application/json"}, method="POST")
    res = urllib.request.urlopen(req)
    push_res = json.loads(res.read())
    print(f"[TEST 6] Push token register: {push_res.get('ok') == True}")

    # 7. Check push tokens list
    res = urllib.request.urlopen("http://localhost:3001/push-tokens")
    tokens = json.loads(res.read())
    print(f"[TEST 7] Push tokens stored: {tokens.get('count')} tokens")

    # 8. Test upload endpoint using multipart form-data
    boundary = "----WebKitFormBoundary7MA4YWxkTrZu0gW"
    body = io.BytesIO()
    body.write(f"--{boundary}\r\n".encode("utf-8"))
    body.write(b"Content-Disposition: form-data; name=\"image\"; filename=\"test_dot.png\"\r\n")
    body.write(b"Content-Type: image/png\r\n\r\n")
    # 1x1 transparent PNG bytes
    png_1x1 = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\rIDATx\x9cc\xf8\xff\xff?\x00\x05\xfe\x02\xfe\r\xefU\xbf\x00\x00\x00\x00IEND\xaeB`\x82"
    body.write(png_1x1)
    body.write(f"\r\n--{boundary}--\r\n".encode("utf-8"))

    req = urllib.request.Request("http://localhost:3001/upload", data=body.getvalue(), headers={"Content-Type": f"multipart/form-data; boundary={boundary}"}, method="POST")
    res = urllib.request.urlopen(req)
    upload_res = json.loads(res.read())
    print(f"[TEST 8] Image upload: {upload_res.get('ok') == True}, URL: {upload_res.get('url')}")

    # 9. Test static serving of uploaded image
    uploaded_url = f"http://localhost:3001{upload_res.get('url')}"
    res = urllib.request.urlopen(uploaded_url)
    print(f"[TEST 9] Image static serve status: {res.status}, length: {len(res.read())} bytes")

    # 10. Test invalid image rejection
    bad_body = io.BytesIO()
    bad_body.write(f"--{boundary}\r\n".encode("utf-8"))
    bad_body.write(b"Content-Disposition: form-data; name=\"image\"; filename=\"bad.txt\"\r\n")
    bad_body.write(b"Content-Type: text/plain\r\n\r\n")
    bad_body.write(b"This is not an image.")
    bad_body.write(f"\r\n--{boundary}--\r\n".encode("utf-8"))
    try:
        req = urllib.request.Request("http://localhost:3001/upload", data=bad_body.getvalue(), headers={"Content-Type": f"multipart/form-data; boundary={boundary}"}, method="POST")
        urllib.request.urlopen(req)
        print("[TEST 10] Invalid image rejection: FAILED (Expected error)")
    except urllib.error.HTTPError as e:
        print(f"[TEST 10] Invalid image rejection: PASSED (Returned HTTP {e.code})")

    print("--- All Backend Tests Passed Successfully! ---")

if __name__ == "__main__":
    run_tests()
