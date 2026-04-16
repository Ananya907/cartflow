/**
 * Logger — Winston-based logging
 *
 * Provides timestamped, leveled logging to both console and file.
 * All cart operations, session events, and errors are logged here
 * for observability and debugging.
 */

const winston = require("winston");
const path = require("path");

const logger = winston.createLogger({
  level: "info",
  format: winston.format.combine(
    winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
    winston.format.printf(({ timestamp, level, message }) => {
      return `[${timestamp}] ${level.toUpperCase()}: ${message}`;
    })
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({
      filename: path.join(__dirname, "../../logs/app.log"),
      maxsize: 5242880, // 5MB
      maxFiles: 3,
    }),
  ],
});

module.exports = logger;
