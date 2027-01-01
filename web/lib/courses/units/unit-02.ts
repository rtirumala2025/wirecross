/** Unit 2: Networked IoT & Linux. Reading chapters by lab. Plain data; see docs/COURSE_AUTHORING_GUIDE.md. */
import type { LabChapter } from "../types";

export const chapters: Record<string, LabChapter> = {
  "ssh-default-creds": {
    how: [
      "SSH (secure shell) can check a user in two ways. With a password, the client sends the password inside the encrypted channel, and the server compares it with a stored hash. With a key, the client proves it holds a private key by signing a value the server chooses, and the server checks that signature against a public key it has on file. The key method never sends a reusable secret over the network, and the server stores only a public key, which is useless to a copier.",
      "Devices often ship with an account whose password appears in a setup script, a manual or a shared disk image. The encryption protects the session from a listener, but it does not stop a login with a valid password. Anyone who knows the password gets a normal, authenticated shell, and the server records nothing suspicious.",
      "The weak point is a credential that exists outside the owner's control. Once the password is public, the only protection left is how hard it is to guess, and defaults are the first guesses that scanners make. A key generated on the owner's machine belongs to no public list.",
    ],
    attack: [
      "An attacker scans an address range for hosts that answer on TCP (transmission control protocol) port 22, then tries the vendor's published or leaked default credentials on each one. A scanner can cover a home network in minutes and a large block of addresses in hours. Any host that accepts a default login gives the attacker a shell the owner never meant to expose.",
      "No exploit is needed, and the attempts look like a few failed logins in the log. The cost is a scanner and a list of defaults, which are widely shared. A login that succeeds on the first try leaves a record that looks just like the owner's own session.",
    ],
    sample: {
      caption: "Provisioning script for a pet feeder, run on its first boot",
      code: "# feeder-provision.sh\nuseradd -m feeder\necho \"feeder:Kibble-7731\" | chpasswd\n# password is printed in the owner's manual\nsystemctl restart ssh",
    },
    fix: [
      "Turn off password logins for SSH, so the server accepts only keys and there is no guessable secret for a scanner to test.",
      "Generate a unique key pair for each device or administrator, and keep each private key on the machine that uses it.",
      "Disable direct root login and use a named operator account, so remote sessions run with limited rights and leave an audit trail.",
      "Remove every credential from setup scripts and images, since anyone who downloads an image can read what it contains.",
    ],
    myth: {
      claim: "Making the default password longer makes the device safe.",
      truth: "Scanners try the vendor default first, and a longer password can still be guessed once it is known or predicted. Key logins remove the password from the login path altogether, which no password length can do.",
    },
    terms: [
      {
        term: "SSH",
        meaning: "Secure shell, an encrypted protocol that gives a remote command line and file transfer on a network.",
      },
      {
        term: "Public key",
        meaning: "A key that can be shared freely and used to check signatures made with its matching private key.",
      },
      {
        term: "Private key",
        meaning: "The secret half of a key pair, kept by its owner and used to sign logins.",
      },
      {
        term: "Credential",
        meaning: "Something a user presents to prove identity, such as a password or a key.",
      },
    ],
  },
  "open-telnet-daemon": {
    how: [
      "Telnet is an old remote login protocol. A client opens a TCP (transmission control protocol) connection, normally to port 23, and passes keystrokes to a daemon on the other end. Option negotiation settles features such as echo and terminal type, but nothing in the protocol encrypts the session. The login name, the password and every command travel as ordinary payload inside TCP segments.",
      "A daemon listens on that port and answers each connection. Any device on the path that can see the frames reads the payload as written. A hub repeats traffic to every port, and a switch mirror port copies it to a monitoring host. On an open Wi-Fi network, a nearby listener receives the same frames.",
      "In this design, a parking gate controller runs its Telnet service for technicians. The technicians use it from the site network, and nothing else on the device is encrypted. The weak point is that the service both accepts logins and carries them in clear text. Turning it off removes that leak, but the replacement must be encrypted, and the port must be blocked at the firewall so an old path stays closed.",
    ],
    attack: [
      "An attacker on the same network segment, or on a mirrored port, starts a packet capture filtered to port 23. They wait for a technician to connect, then read the login name, the password and the commands typed afterward. Capture tools are free and standard, and the attacker needs no access beyond the segment.",
      "The cost is time and a quiet place on the network. The device logs only an ordinary login, so the technician sees nothing unusual, and the attacker can come back for the next session. Every session that follows the same path can be read in the same way.",
    ],
    sample: {
      caption: "Packet capture of a technician's Telnet login, filtered to port 23",
      code: "10:14:02 10.0.4.22 -> 10.0.4.9 TCP 23 [PSH]\n  tech\n10:14:03 10.0.4.9 -> 10.0.4.22 TCP 23 [PSH]\n  Password:\n10:14:06 10.0.4.22 -> 10.0.4.9 TCP 23 [PSH]\n  Gate-Ctl-4471",
    },
    fix: [
      "Stop the Telnet service and remove it from every startup list, so nothing on the device answers on port 23.",
      "Offer encrypted remote login with key authentication, and move the technicians' workflow to it so management keeps working.",
      "Close the old port at the firewall, so a forgotten service or a second daemon cannot be reached from the network.",
      "Test from the network side after the change: a port scan should show nothing on port 23, and the encrypted login should still work.",
    ],
    myth: {
      claim: "Moving Telnet to a high port number keeps it private.",
      truth: "Port scanners check every port, and the login still crosses the network in clear text. A new port number changes only how long a scanner takes to find the service, while the password stays readable to any listener on the path.",
    },
    terms: [
      {
        term: "TCP port",
        meaning: "A numbered endpoint that a service listens on for a specific kind of connection.",
      },
      {
        term: "Daemon",
        meaning: "A background program that waits for requests, such as a remote login service.",
      },
      {
        term: "Packet capture",
        meaning: "A recording of network frames, made by a tool that saves the bytes a device sends and receives.",
      },
      {
        term: "Mirror port",
        meaning: "A switch setting that copies traffic from one port to another so a monitoring host can see it.",
      },
    ],
  },
  "http-cleartext-login": {
    how: [
      "A TLS (transport layer security) handshake runs before any page data moves. The server presents a certificate that binds its public key to its name, and the certificate is signed by an authority the browser trusts. The two ends agree on a cipher and derive session keys from a key exchange that a passive listener cannot complete. After the handshake, each record is encrypted and authenticated, so a change in transit is detected.",
      "Without TLS, the browser sends the form fields as plain text in the request body. An HTTP (hypertext transfer protocol) request has a readable request line, readable headers and a readable body. Anyone on the path reads them exactly as written. No certificate check happens, so the client cannot confirm that it reached the device it meant to reach.",
      "In this design, a power strip's web panel accepts a login form over plain HTTP. The login is a password in a readable body, and the session cookie that follows is a readable token. The weak point is the gap between the login and the channel. Encryption must cover the whole exchange, from the first request to the last response.",
    ],
    attack: [
      "An attacker on the network path, such as the same Wi-Fi segment or a mirrored port, captures the HTTP traffic while someone uses the form. The capture shows the form fields directly, so the password is read as soon as the login is sent. A session cookie set over plain HTTP is also readable, and a copied cookie can open the panel without the password at all.",
      "The cost is a capture tool and the patience to wait for a login. The device logs a normal session, so the owner has no reason to suspect that anyone read it. A single captured cookie can also be reused from another machine until the server expires it.",
    ],
    sample: {
      caption: "Captured HTTP login to a power strip's web form, on port 80",
      code: "POST /login HTTP/1.1\nHost: pdu-rack4.local\nContent-Type: application/x-www-form-urlencoded\n\nuser=ops&pass=Rack-4-Bravo-19",
    },
    fix: [
      "Encrypt the entire session, since a session cookie or an admin action is valuable on its own.",
      "Set the Secure and HttpOnly flags on session cookies, so the browser sends them only over TLS and scripts cannot read them.",
      "Redirect requests on the plain port to the encrypted address, so a user who types the old address still arrives over TLS.",
      "Send the Strict-Transport-Security header so that browsers refuse plain HTTP to the site after their first secure visit.",
    ],
    myth: {
      claim: "Hashing the password in the browser before sending it keeps the password safe.",
      truth: "The hash becomes the credential. A captured hash logs in just as well as the password did, because the server accepts it unchanged. Only TLS protects the value in transit.",
    },
    terms: [
      {
        term: "TLS",
        meaning: "Transport layer security, the protocol that encrypts a connection and lets the client check the server's identity.",
      },
      {
        term: "Certificate",
        meaning: "A signed document that binds a server's public key to its name, so a client can check who it is talking to.",
      },
      {
        term: "Session cookie",
        meaning: "A small token the browser returns with each request to show that it is still logged in.",
      },
      {
        term: "HSTS",
        meaning: "HTTP Strict Transport Security, a response header that tells a browser to use only encrypted connections to a site.",
      },
    ],
  },
  "web-command-injection": {
    how: [
      "A shell reads a command line, splits it into words, expands variables and subshells, and then runs each command it finds. Characters such as semicolons, pipes, ampersands and backticks mark boundaries or operators. The program being run never sees those boundaries. It only receives the arguments the shell produced.",
      "Building a command by joining strings creates one text whose boundaries depend on what the user typed. The developer intended the input to be a single argument, but the shell reads it with its own grammar. Any separator in the input becomes a separator in the command, so the input decides what runs next.",
      "In this design, a network video recorder's traceroute page passes the target text into a shell string and reads the output back into the page. The weak point is the string join itself. A check applied after the join can be bypassed if it misses a character, and a blocklist tends to miss one eventually.",
    ],
    attack: [
      "An attacker submits input that closes the expected argument and appends a second command. The page shows the first command's output, and the extra command's output appears there too, since the handler returns everything it collects. When no output is shown, a timing difference or an outbound request confirms that the command ran.",
      "The attack needs only a browser and a few minutes of trial. It runs with the permissions of the web service, so a single request can reach much of the device. The cost is close to zero, and the attacker can repeat the request as often as they like.",
    ],
    sample: {
      caption: "Traceroute handler on a network video recorder, Python",
      code: "import os\ndef trace_route(target):\n    # target is used without checks\n    cmd = \"traceroute \" + target\n    return os.popen(cmd).read()",
    },
    fix: [
      "Validate the input against a strict format, such as an IP version 4 address or a host name pattern, and reject everything else before use.",
      "Pass arguments as a list to a process call that uses no shell, so the text stays one argument whatever characters it contains.",
      "Run the diagnostic process with the lowest privileges the page needs, so a bypass cannot reach the rest of the device.",
      "Log rejected input and report failures to the user instead of hiding them, so abuse attempts stay visible.",
    ],
    myth: {
      claim: "Escaping quote marks or banning a few symbols makes the input safe.",
      truth: "Blocklists miss characters, encodings and shell features, and each new shell feature adds a case to test. The shell still parses the string after escaping. A strict format check or a process call without a shell is what holds.",
    },
    terms: [
      {
        term: "Shell",
        meaning: "A program that reads command text, expands it and runs the commands it contains.",
      },
      {
        term: "Metacharacter",
        meaning: "A character such as a semicolon or pipe that a shell treats as an operator instead of as plain text.",
      },
      {
        term: "Allowlist",
        meaning: "A list of the only values that are accepted, with everything else refused.",
      },
      {
        term: "Argument",
        meaning: "One value passed straight to a program. No shell reads it, so a semicolon in it stays a semicolon.",
      },
    ],
  },
  "snmp-default-community": {
    how: [
      "SNMP (simple network management protocol) lets a manager query devices over UDP (user datagram protocol), usually on port 161. Requests such as get and set name objects in a management information base (MIB), a tree of values the device exposes, such as interface counters and system names. In versions 1 and 2c, each packet carries a community string, and the device compares it with its configured strings before it answers.",
      "The community string is a shared text value sent in every packet, so a capture reveals it to anyone on the path. Vendors ship well-known values in their manuals, and those values are tried by scanners. The device has no other test to apply, so the string alone decides what a caller may read or change.",
      "In this design, a network switch keeps a read-only community for its monitoring tool. The string is in the manual and is the same on every unit. The weak point is a shared, reusable value that crosses the network in clear text. SNMPv3 replaces it with named users that prove identity with a keyed message authentication code (HMAC) and can encrypt each message.",
    ],
    attack: [
      "An attacker scans a network for hosts answering on UDP port 161, then tries the published community strings. A successful query returns the system name, interface list and neighbor data, which maps the network for later steps. A capture of any query shows the string, so one observation is enough to reuse it.",
      "The cost is a scanner and a list of defaults, and the attack leaves only ordinary query records. The attacker can read everything the community allows, and a writable community allows changes too. Read-only access is often enough to plan a later step.",
    ],
    sample: {
      caption: "Capture of an SNMP v2c request from a monitoring server to a switch",
      code: "UDP 10.1.2.40:51812 -> 10.1.2.3:161 (len 52)\n  version:   2c (1)\n  community: switchread          <- clear text\n  PDU:       get-request sysName.0",
    },
    fix: [
      "Move to SNMPv3 with named users, enabling both authentication and privacy, so each request proves identity and is encrypted.",
      "Limit read access to known management addresses, and never grant write access to a community or user that does not need it.",
      "Remove the vendor default community names from the device, since they appear in public manuals and in scan lists.",
      "Review which parts of the MIB each user can reach, because a read on the whole tree can expose neighbors, interfaces and configuration.",
    ],
    myth: {
      claim: "A very long community string is as strong as SNMPv3.",
      truth: "SNMP v2c sends the community string in every packet in clear text, so length gives no protection on the wire. Only the authentication and encryption steps of SNMPv3 keep a captured request from revealing a reusable secret.",
    },
    terms: [
      {
        term: "Community string",
        meaning: "A shared text value that SNMP v1 and v2c use as their only access check.",
      },
      {
        term: "MIB",
        meaning: "Management information base, a tree of named objects that an SNMP agent exposes for reading or writing.",
      },
      {
        term: "Agent",
        meaning: "The software on a device that answers SNMP requests from a manager.",
      },
      {
        term: "HMAC",
        meaning: "A keyed hash attached to a message, so the receiver can verify that the sender holds the shared key.",
      },
    ],
  },
  "unauth-mqtt-broker": {
    how: [
      "MQTT (message queuing telemetry transport) connects each client to a broker over TCP (transmission control protocol). A client sends a CONNECT packet that can carry a username and password, then publishes messages to topics or subscribes with filters. A hash sign in a filter matches every topic below a level, and a plus sign matches one level. The broker forwards each message to every client whose filter matches, so a broad subscription receives a great deal of data.",
      "A secure broker uses three separate settings. It checks credentials in the CONNECT packet, it checks each publish and subscribe against an access control list, and it encrypts the session with TLS (transport layer security). A broker can enforce the second check only for clients that identify themselves. An anonymous client gives the access list no identity to evaluate.",
      "In this design, a cold-room sensor network at a supermarket publishes readings and accepts commands through one broker. Any device on the store network can reach it. The weak point is the absence of an identity. Topic names show what each sensor reports, and an anonymous client that can publish can also send commands on the control topics.",
    ],
    attack: [
      "An attacker on the network connects without credentials and subscribes to a broad filter. The broker returns a steady stream of readings and status messages, which maps the site and its control topics. The attacker then publishes a message to a control topic, and any device that acts on it responds. The broker treats each step as ordinary traffic.",
      "The cost is a client library and a short scan to find the broker port. No exploit is needed, and the attack depends only on reaching the network. Because the broker keeps no record of who connected, the owner has no way to tell the attacker's session from a real sensor's.",
    ],
    sample: {
      caption: "Broker log for an anonymous client on a supermarket cold-room network",
      code: "10:02:11 anon-4f2 CONNECT user=<none>  accepted\n10:02:12 anon-4f2 SUBSCRIBE  #\n10:02:19 anon-4f2 PUBLISH sites/store7/ctrl/fan  ON\n10:02:19 anon-4f2 PUBLISH sites/store7/ctrl/fan  accepted",
    },
    fix: [
      "Require a credential for every client, so the broker has an identity to check against each request.",
      "Write an access control list that limits each identity to the topics it owns, for both publish and subscribe.",
      "Encrypt the listener with TLS, and close the plaintext port on any interface that faces a shared network.",
      "Issue per-device credentials rather than one shared login, so that one stolen value revokes one device rather than the whole fleet.",
    ],
    myth: {
      claim: "Placing the broker on a private network makes anonymous access safe.",
      truth: "A private network only limits who can reach the broker. Any compromised sensor, laptop or visitor on that segment can reach every topic. Identity checks and topic limits still have to be enforced at the broker itself.",
    },
    terms: [
      {
        term: "Broker",
        meaning: "A server that receives published messages and forwards them to the clients subscribed to each topic.",
      },
      {
        term: "Topic",
        meaning: "A slash-separated name, like a path in a tree, that groups related messages.",
      },
      {
        term: "Wildcard",
        meaning: "A filter symbol that matches more than one topic, such as the hash sign matching everything below a level.",
      },
      {
        term: "Access control list",
        meaning: "A table that lists which identity may publish to or subscribe to each topic.",
      },
    ],
  },
};
