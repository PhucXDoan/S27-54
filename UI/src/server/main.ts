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

import nodemailer from 'nodemailer';
import express    from 'express';
import * as zod   from 'zod';





////////////////////////////////////////////////////////////////////////////////
//
// Top-level definitions.
//



const BINARY_PAYLOAD_SIZE = 64 * 1024; // Should match on the firmware side.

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
    threshold        : 100,
    cooldown_ms      : 5 * 60 * 1000,
};



const Device_Payload_Schema = zod.z.object({
    device_id           : zod.z.string(),
    a_very_useful_value : zod.z.number(),
});

type Device_Payload = zod.z.infer<typeof Device_Payload_Schema>;



const Telemetry_Sample_Schema = zod.z.object({
    device_id : zod.z.string().min(1).max(80),
    timestamp : zod.z.string().datetime(),
    sequence  : zod.z.number().int().nonnegative(),
    value     : zod.z.number().finite(),
});

type Telemetry_Sample = zod.z.infer<typeof Telemetry_Sample_Schema>;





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

        const payload = request.body as Buffer;

        let valid = payload.length === BINARY_PAYLOAD_SIZE;

        for (
            let i = 0;
            valid && i < payload.length;
            i += 1
        ) {
            if (payload[i] !== (i & 0xFF)) {
                valid = false;
            }
        }

        if (!valid) {
            result.status(400).json({
                received_bytes : payload.length,
                pattern_valid  : false,
            });
            return;
        }

        result.json({
            received_bytes : payload.length,
            pattern_valid  : true,
        });

        console.log(`Binary POST: ${payload.length} bytes : ${payload.toString('hex', 0, 16)}...`);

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

        fetch('https://textbelt.com/text', {
            method  : 'post',
            headers : { 'Content-Type' : 'application/json' },
            body    : JSON.stringify({
                phone   : '6289993600',
                message : 'Hello world!!! S27-54',
                key     : configuration.textbelt_api_key,
            }),
        })
            .then(response => response.json())
            .then(data => console.log(data));

    } break;

}



let demo_sequence = 0;

setInterval(() => {

    demo_sequence += 1;

    let sample : Telemetry_Sample = {
        device_id : 'SERVER-DEMO',
        timestamp : (new Date()).toISOString(),
        sequence  : demo_sequence,
        value     : 100 + 35 * Math.sin(Date.now() / 2_500),
    };

    for (const client of telemetry_clients) {
        client.write(`data: ${JSON.stringify(sample)}\n\n`);
    }

}, 250);
