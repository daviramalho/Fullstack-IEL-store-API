const express = require('express');
const qs = require('qs');
const config = require('./config');
const routes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

// arrayLimit 0 faz option[45]=GG,PP virar { '45': 'GG,PP' } (e não um array compactado)
app.set('query parser', (str) => qs.parse(str, { arrayLimit: 0 }));

// limite alto porque as imagens dos produtos chegam em base64
app.use(express.json({ limit: '50mb' }));
app.use('/media', express.static(config.uploadDir));
app.use(routes);
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
