// Resolve installed dependencies in Backend; configuration remains in Backend/.env.
import 'dotenv/config';
export { default as express, Router } from 'express';
export { default as mysql } from 'mysql2/promise';
