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
    smtp_host        :        get_from_process_env('SMTP_HOST'       ),
    smtp_port        : Number(get_from_process_env('SMTP_PORT'       )),
    smtp_user        :        get_from_process_env('SMTP_USER'       ),
    smtp_pass        :        get_from_process_env('SMTP_PASS'       ),
    alert_to         :        get_from_process_env('ALERT_TO'        ),
    textbelt_api_key :        get_from_process_env('TEXTBELT_API_KEY'),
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
        to      : configuration.alert_to,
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

const app = express();
app.use(express.json());



const telemetry_clients = new Set<express.Response>();

app.get('/api/telemetry/stream', (request, result) => {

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



app.post(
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

        console.log(`Got: ${JSON.stringify(device_payload)}`);

    },
);





////////////////////////////////////////////////////////////////////////////////
//
// TODO.
//

switch (Number(0)) {

    case 0: {

        app.listen(3000, () => console.log('Listening on port 3000'));

    } break;

    case 1: {

        send_alert_via_sms(
            '6289993600',
            'Hello world!!! S27-54',
        )
            .then(response => response.json())
            .then(data => console.log(data));

    } break;

}



let demo_sequence = 0;

setInterval(() => {

    demo_sequence += 1;

    let sample : Device_Telemetry = {
        device_id : 'SERVER-DEMO',
        timestamp : (new Date()).toISOString(),
        sequence  : demo_sequence,
        value     : 100 + 35 * Math.sin(Date.now() / 2_500),
    };

    for (const client of telemetry_clients) {
        client.write(`data: ${JSON.stringify(sample)}\n\n`);
    }

}, 250);
