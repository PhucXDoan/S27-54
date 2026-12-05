// Set up dependencies with `npm install`.
//
// Make a local `.env` file like:
// ```
//     SMTP_HOST=smtp.gmail.com
//     SMTP_PORT=465
//     SMTP_USER=GMAIL_NAME_HERE@gmail.com
//     SMTP_PASS=APP_PASSWORD_HERE
//     ALERT_TO=DESTINATION_HERE@gmail.com
// ```
//
// For the `SMTP_USER` account, ensure that 2FA is enabled.
// When it is, an "app password" can be made for the Google account: https://myaccount.google.com/apppasswords
// It'll look something like `abcd efgh ijkl mnop`. The spaces are okay.

import nodemailer         from 'nodemailer';
import express            from 'express';
import * as zod           from 'zod';
import * as binary_parser from 'binary-parser';
import * as fs            from 'node:fs';
import * as path          from 'node:path';





////////////////////////////////////////////////////////////////////////////////
//
// Definitions that must be the same on the firmware side.
//



const DEVICE_PAYLOAD_SIZE = 64 * 1024;

const Device_Payload_Sample =
    new binary_parser.Parser()
        .doublele('timestamp_ms')
        .doublele('value');

const Device_Payload =
    new binary_parser.Parser()
        .int32le('sample_count')
        .array('sample_buffer', { type: Device_Payload_Sample, length: 128 });





////////////////////////////////////////////////////////////////////////////////
//
// Other definitions and declarations.
//



const get_from_process_env = (name : string) : string => {

    const value = process.env[name];

    if (!value) {
        throw new Error(`Missing environment variable: ${name}`);
    }

    return value;

}

const configuration = {
    smtp_host             :        get_from_process_env('SMTP_HOST'            ),
    smtp_port             : Number(get_from_process_env('SMTP_PORT'            )),
    smtp_user             :        get_from_process_env('SMTP_USER'            ),
    smtp_pass             :        get_from_process_env('SMTP_PASS'            ),
    textbelt_api_key      :        get_from_process_env('TEXTBELT_API_KEY'     ),
    textbelt_phone_number :        get_from_process_env('TEXTBELT_PHONE_NUMBER'),
};



const Device_Telemetry_Schema = zod.z.object({
    device_id : zod.z.string().min(1).max(80),
    timestamp : zod.z.string().datetime(),
    sequence  : zod.z.number().int().nonnegative(),
    value     : zod.z.number().finite(),
});

type Device_Telemetry = zod.z.infer<typeof Device_Telemetry_Schema>;





////////////////////////////////////////////////////////////////////////////////
//
// Stuff for alerting.
//

const email_transporter = nodemailer.createTransport({
    host   : configuration.smtp_host,
    port   : configuration.smtp_port,
    secure : configuration.smtp_port === 465,
    auth   : {
        user : configuration.smtp_user,
        pass : configuration.smtp_pass,
    },
});

const send_alert_via_email = async (subject : string, body : string) : Promise<void> => {
    await email_transporter.sendMail({
        from    : configuration.smtp_user,
        to      : configuration.textbelt_phone_number,
        subject : subject,
        text    : body,
    });
}

const send_alert_via_sms = async (phone : string, message : string) : Promise<Response> => {
    return fetch('https://textbelt.com/text', {
        method  : 'post',
        headers : { 'Content-Type' : 'application/json' },
        body    : JSON.stringify({
            phone   : phone,
            message : message,
            key     : configuration.textbelt_api_key,
        }),
    });
}





////////////////////////////////////////////////////////////////////////////////
//
// Stuff for the server.
//

const express_server = express();
express_server.use(express.json());



const ALERT_THRESHOLD   = 1.5;
const ALERT_COOLDOWN_MS = 10_000;
let demo_sequence       = 0;
let last_alert_ms       = -Infinity;

express_server.post(
    '/device_payload',
    express.raw({
        type  : 'application/octet-stream',
        limit : '128kb',
    }),
    (request, result) => {

        const request_body_buffer = request.body as Buffer;
        const device_payload      = Device_Payload.parse(request_body_buffer);

        result.json({
            received_bytes : request_body_buffer.length,
            pattern_valid  : true,
        });

        console.log(`Got: ${device_payload.sample_count}`);

        const batch : Device_Telemetry[] = [];

        for (let i = 0; i < device_payload.sample_count; i += 1) {

            const sample = device_payload.sample_buffer[i];

            demo_sequence += 1;

            batch.push({
                device_id : 'SERVER-DEMO',
                timestamp : new Date(sample.timestamp_ms).toISOString(),
                sequence  : demo_sequence,
                value     : sample.value,
            });

        }

        const triggered = batch.some(sample => sample.value >= ALERT_THRESHOLD) && Date.now() - last_alert_ms >= ALERT_COOLDOWN_MS;

        if (triggered) {
            console.log(`Triggered`);
            last_alert_ms = Date.now();
            send_alert_via_sms(
                configuration.textbelt_phone_number,
                `[S27-54] Alert: signal value exceeded ${ALERT_THRESHOLD}.`,
            );
        }

        for (const client of telemetry_clients) {
            client.write(`data: ${JSON.stringify({ alert: triggered, batch })}\n\n`);
        }

    },
);



const telemetry_clients = new Set<express.Response>();

express_server.get('/api/telemetry/stream', (request, result) => {

    result
        .status(200)
        .set({
            'Content-Type'      : 'text/event-stream',
            'Cache-Control'     : 'no-cache, no-transform',
            'Connection'        : 'keep-alive',
            'X-Accel-Buffering' : 'no',
        });

    result.flushHeaders();

    telemetry_clients.add(result);

    const heartbeat = setInterval(
        () => result.write(': keep-alive\n\n'),
        15_000,
    );

    result.on('close', () => {
        clearInterval(heartbeat);
        telemetry_clients.delete(result);
    });

});





////////////////////////////////////////////////////////////////////////////////
//
// Serving the foals data file.
//

const FOALS_FILE = path.resolve(import.meta.dirname, '../foals.json');

express_server.get('/api/foals', (request, result) => {

    const data = fs.readFileSync(FOALS_FILE, 'utf-8');
    result.json(JSON.parse(data));

});



express_server.post('/api/foals/:foalId/settings', (request, result) => {

    const foal_id = request.params.foalId;
    const new_settings = request.body;

    const data = JSON.parse(fs.readFileSync(FOALS_FILE, 'utf-8'));
    const foal = data.foals.find((f : { id : string }) => f.id === foal_id);

    if (!foal) {
        result.status(404).json({ error : `Foal not found: ${foal_id}` });
        return;
    }

    foal.settings = new_settings;
    fs.writeFileSync(FOALS_FILE, JSON.stringify(data, null, 4));
    result.json({ ok : true, foal_id, settings : new_settings });

});



express_server.post('/api/foals/:foalId/alerts/:alertId/acknowledge', (request, result) => {

    const foal_id = request.params.foalId;
    const alert_id = request.params.alertId;

    const data = JSON.parse(fs.readFileSync(FOALS_FILE, 'utf-8'));
    const foal = data.foals.find((f : { id : string }) => f.id === foal_id);

    if (!foal) {
        result.status(404).json({ error : `Foal not found: ${foal_id}` });
        return;
    }

    const alert = foal.alerts.find((a : { id : string }) => a.id === alert_id);

    if (!alert) {
        result.status(404).json({ error : `Alert not found: ${alert_id}` });
        return;
    }

    alert.acknowledged = true;
    alert.acknowledged_at = new Date().toISOString();
    alert.acknowledged_by = 'UI';

    fs.writeFileSync(FOALS_FILE, JSON.stringify(data, null, 4));
    result.json({ ok : true, foal_id, alert_id });

});






////////////////////////////////////////////////////////////////////////////////
//
// TODO.
//

switch (Number(0)) {

    case 0: {

        express_server.listen(3000, () => console.log('Listening on port 3000'));

    } break;

    case 1: {

        send_alert_via_sms(
            configuration.textbelt_phone_number,
            'Hello world!!! S27-54',
        )
            .then(response => response.json())
            .then(data => console.log(data));

    } break;

}
