from flask import Flask, send_from_directory
from flask_ngrok import run_with_ngrok

app = Flask(__name__, static_url_path='', template_folder='../')


@app.route('/lib/<path:path>')
def send_lib(path):
    return send_from_directory('../lib', path)


@app.route('/js/<path:path>')
def send_js(path):
    if '.js' not in path[-3:]:
        path += '.js'
    return send_from_directory('../js', path)


@app.route('/css/<path:path>')
def send_css(path):
    return send_from_directory('../css', path)


@app.route('/assets/<path:path>')
def send_assets(path):
    return send_from_directory('../assets', path)


@app.route('/volume/<path:path>')
def send_volume(path):
    return send_from_directory('../volume', path)

@app.route('/transfunc/<path:path>')
def send_transferfunc(path):
    return send_from_directory('../transfunc', path)

@app.route('/data-description/<path:path>') 
def send_desc(path):
    return send_from_directory('../data-description', path)


@app.route('/about.html')
def about():
    return send_from_directory('../', 'about.html')


@app.route('/')
def root():
    return send_from_directory('../', 'index.html')


@app.route('/index.html')
def index_page():
    return send_from_directory('../', 'index.html')


if __name__ == "__main__":
    run_with_ngrok(app)
    app.run()
