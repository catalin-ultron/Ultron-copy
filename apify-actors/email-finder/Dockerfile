FROM apify/actor-python:3.13

COPY requirements.txt ./
RUN pip install -r requirements.txt

COPY . ./
RUN python3 -m compileall -q src/

RUN useradd --create-home apify && \
    chown -R apify:apify ./
USER apify

CMD ["python3", "-m", "src"]
