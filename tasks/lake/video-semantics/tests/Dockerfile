FROM yuque-syntax-harbor/verifier-base:1.0.0

WORKDIR /tests
COPY spec.json test.sh instruction.md reference.txt ./
RUN chmod +x /tests/test.sh
