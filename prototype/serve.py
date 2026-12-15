"""Local preview with station URLs."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import re

class Preview(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(Path(__file__).resolve().parent),**kwargs)
    def do_GET(self):
        path=urlsplit(self.path).path
        if re.fullmatch(r'/[a-z0-9-]+/',path):
            self.send_response(302)
            self.send_header('Location',self.path.replace(path,path[:-1],1))
            self.end_headers()
            return
        if re.fullmatch(r'/[a-z0-9-]+',path):
            self.path='/index.html'
        super().do_GET()
if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1',8776),Preview).serve_forever()
