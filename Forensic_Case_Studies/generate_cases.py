"""
Generate 10 fictional forensic case-study DOCX documents + master index.

FICTIONAL CONTENT ONLY - created for testing/demonstration of the
EvidenceFusion AI web application. No real people, addresses or events.

Run:  python generate_cases.py
Out:  ../Forensic_Case_Studies/*.docx
"""

import csv
from pathlib import Path

from docx import Document
from docx.shared import Pt, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH

OUT = Path(__file__).resolve().parent.parent / "Forensic_Case_Studies"
OUT.mkdir(parents=True, exist_ok=True)

DISCLAIMER = (
    "FICTIONAL CASE STUDY - FOR TESTING AND DEMONSTRATION ONLY. "
    "This document does not describe a real criminal case. All names, "
    "locations, case numbers and findings are invented."
)

# Each case: id, title, category, status, then the 13 required sections as
# (heading, [paragraph, ...]) pairs so the parser can find them reliably.
CASES = [
    {
        "id": "FC-2026-001",
        "title": "Homicide of a Night-Shift Supervisor at a Riverside Warehouse",
        "category": "Murder Investigation",
        "status": "Closed - Charge filed, awaiting trial",
        "sections": [
            ("Case Background", [
                "On 14 March 2026 at approximately 06:12 hrs, the body of a 43-year-old "
                "warehouse night-shift supervisor was discovered by a morning-shift forklift "
                "operator inside Loading Bay 3 of a riverside distribution facility. The "
                "facility operates a single-access security model after 22:00 hrs, with one "
                "guarded vehicle gate and a recessed service door on the eastern elevation.",
                "The deceased had completed eleven consecutive night shifts and was known to "
                "remain on site for roughly twenty minutes after his shift to complete the "
                "shift-handover log. Investigators treated the case as suspicious from the "
                "outset because the shift-handover log for 13/14 March was missing from the "
                "supervisor's office and the office safe was found open and empty of its "
                "cash float.",
            ]),
            ("Incident Description", [
                "Post-mortem examination placed the time of death between 23:40 hrs on "
                "13 March and 01:15 hrs on 14 March. The cause of death was a single "
                "incised wound to the left posterior neck severing the left vertebral artery, "
                "with a secondary defensive incised wound across the dorsum of the right hand.",
                "The victim was found in a supine position with the head turned toward the "
                "bay's interior, approximately 1.9 m from the office door. There was no "
                "evidence of forced entry to the building, the perimeter fence or the "
                "vehicle gate, which directed the investigation toward an offender with "
                "legitimate access credentials.",
            ]),
            ("Crime Scene Details", [
                "The scene was divided into four zones: Zone A (Loading Bay 3 floor, "
                "0-6 m from the body), Zone B (supervisor's office and corridor), "
                "Zone C (service door and eastern perimeter), and Zone D (vehicle gate "
                "and guard hut). The floor of Zone A was sealed with physical barriers and "
                "a single established entry/exit path was maintained for all personnel.",
                "Environmental conditions at first attendance were 4 degrees Celsius with "
                "light drizzle. The bay is partially roofed, so the area immediately "
                "surrounding the body remained dry while the outer 3 m of Zone A was damp, "
                "a factor later relevant to the interpretation of bloodstain drying patterns.",
                "Twenty-two numbered evidence markers were placed. Lighting for scene "
                "documentation was provided by a portable LED array at 5600 K to maintain "
                "colour fidelity in photographs.",
            ]),
            ("Evidence Collected", [
                "Item 001 - A folding box cutter with a retractable blade, recovered from "
                "beneath a pallet 1.4 m south of the body; bloodstained on both faces of "
                "the blade housing.",
                "Item 002 - A 2.1 m length of braided polyester rope recovered from a "
                "waste skip in Zone C, bearing two hairs and a single dried blood droplet.",
                "Item 003 - The victim's mobile handset, screen cracked, recovered from the "
                "victim's left trouser pocket.",
                "Item 004 - The Digital Video Recorder (DVR) unit and its hard disk, seized "
                "in place from the guard hut with a write-blocker attached before removal.",
                "Item 005 - Nine soil and botanical samples from the service-door threshold "
                "and the offender's probable approach route along the river bank.",
                "Item 006 - The supervisor's shift-handover log book (12-13 March), recovered "
                "from a drainage channel 40 m east of the service door, water damaged.",
                "Item 007 - Latent print lifts from the office safe door, the office light "
                "switch and the service-door internal handle.",
                "Item 008 - Two discarded nitrile gloves recovered from the drainage channel "
                "adjacent to Item 006.",
            ]),
            ("Forensic Examination Required", [
                "1. Bloodstain pattern analysis of Zone A to establish the mechanism, "
                "number and direction of blows.",
                "2. DNA profiling of blood on Item 001, Item 002 and Item 008, together "
                "with reference buccal swabs from the victim and elimination samples from "
                "all staff on shift.",
                "3. Toolmark comparison between the blade of Item 001 and the incised "
                "wounds, and between Item 001 and the damaged lock plate of the office safe.",
                "4. Digital forensic examination of Item 004 to recover the pre-seizure "
                "recording window and to establish whether footage had been deleted.",
                "5. Cell-site analysis and handset forensics on Item 003.",
                "6. Palynological and soil comparison of Item 005 against reference samples "
                "from the river bank and the vehicle gate.",
                "7. Fibre and hair examination of Item 002 against the victim's clothing.",
                "8. Questioned-document examination of the recovered log book to determine "
                "whether the final entry was written by the victim.",
            ]),
            ("Investigation Procedure", [
                "The scene was held for thirty-one hours. A forensic scene coordinator "
                "maintained the scene log, and every exhibit was uniquely numbered, "
                "photographed in situ with a scale, bagged, sealed with tamper-evident "
                "tape and signed at each transfer. A continuity record was kept for all "
                "eight exhibits.",
                "The DVR image was exported through a hardware write-blocker to two "
                "verified working copies; the original disk was retained unaltered as the "
                "master exhibit and its SHA-256 and SHA-512 hashes were recorded before "
                "and after export.",
                "Witness statements were taken from eleven employees, the gate guard and "
                "two residents of the opposite river bank. The victim's handset was "
                "examined under a lawful production order rather than by coercion.",
                "The investigation adopted a hypothesis-testing approach: the "
                "no-forced-entry hypothesis, the known-access hypothesis and the "
                "predatory-stranger hypothesis were each tested against the physical, "
                "digital and testimonial evidence and formally eliminated or retained.",
            ]),
            ("Tools and Techniques Used", [
                "Alternate light source (365 nm and 455 nm) for latent print and biological "
                "stain visualisation; cyanoacrylate fuming followed by magnetic powder "
                "development for porous and non-porous surfaces.",
                "String-and-protractor bloodstain directionality analysis, backed by "
                "back-calculation of impact angle from stain ellipticity.",
                "Capillary electrophoresis DNA typing with a 24-locus autosomal STR kit "
                "plus Y-STR and mtDNA sequencing for the hair on Item 002.",
                "Comparison microscopy and stereomicroscopy for toolmark examination; "
                "scanning electron microscopy with energy-dispersive X-ray spectroscopy "
                "(SEM-EDX) for blade-surface deposits.",
                "Hardware write-blocker (Tableau T356789iu) with EnCase and FTK Imager "
                "for forensic disk imaging; hash verification with SHA-256 and SHA-512.",
                "Cellebrite UFED and Physical Analyzer for handset extraction; CDR "
                "parsing and cell-site analysis using a propagation model at 1:25,000.",
                "Fourier-transform infrared spectroscopy (FTIR) for fibre identification "
                "and polarised light microscopy for soil and botanical comparison.",
            ]),
            ("Forensic Findings", [
                "Bloodstain pattern analysis identified three distinct families of "
                "stains in Zone A: (a) impact spatter of 1-3 mm diameter in a 140-degree "
                "arc above the victim's head, (b) four cast-off trails on the pallet "
                "racking at heights of 1.62 m, 1.71 m, 1.74 m and 1.88 m, and (c) a "
                "large transfer wipe on the pallet adjacent to the body. The cast-off "
                "trails are consistent with a minimum of four blows delivered with a "
                "hand-held implement.",
                "DNA profiling produced a single-source male profile on the blade housing "
                "of Item 001 that did not match the victim and did not match any of the "
                "thirty-four elimination samples. The dried droplet on Item 002 yielded a "
                "partial mixture attributed to the victim.",
                "The toolmark examination concluded that the blade of Item 001 produced "
                "the striation pattern on the damaged safe lock plate with a high degree "
                "of agreement, and that the wound morphology is consistent with the same "
                "class of blade.",
                "The DVR export revealed that the recording between 23:31 and 00:58 hrs "
                "had been overwritten by the recorder's own loop function after the "
                "retention setting was changed from thirty days to one day at 23:29 hrs. "
                "The configuration change was made from a session authenticated with the "
                "gate guard's credentials.",
                "Handset examination recovered a message thread showing a dispute over "
                "an unrecorded cash float of 4,800 units, and a call attempt to the "
                "regional manager at 23:52 hrs that did not connect.",
                "Soil and pollen from Item 005 matched the river-bank reference samples "
                "and included pollen typical of the invasive plant stands along that "
                "stretch, but was absent from the vehicle-gate approach.",
                "Palynological examination of the log book and latent prints on the safe "
                "door identified a single contributor whose profile matched the "
                "unidentified male DNA from Item 001.",
            ]),
            ("Evidence Analysis", [
                "The convergence of four independent evidence streams - the "
                "unmatched DNA on the weapon, the toolmark agreement with the safe, the "
                "soil/pollen transfer from the river-bank route, and the DVR retention "
                "change under the guard's credentials - supports a single conclusion "
                "that the offender was an employee with legitimate after-hours access who "
                "approached via the river bank rather than the vehicle gate.",
                "The absence of forced entry eliminates the predatory-stranger hypothesis. "
                "The four cast-off trails exclude a single blow and are inconsistent with "
                "an accident or self-inflicted injury. The defensive wound on the "
                "victim's right hand indicates the victim was conscious and resisting "
                "at the onset of the attack.",
                "The timing of the DVR configuration change two minutes before the "
                "estimated window of death demonstrates premeditation: the offender "
                "understood the surveillance system and acted to destroy the record "
                "before the offence.",
                "The scene's single-access security model, the missing cash float and "
                "the missing handover log together establish a financial motive, "
                "corroborated by the recovered message thread.",
                "No evidence was found to support the involvement of a second offender. "
                "All exhibit continuity records were complete, and every exhibit was "
                "verified against its recorded SHA-256 hash prior to analysis, "
                "confirming the integrity of the working copies used throughout.",
            ]),
            ("Conclusion", [
                "The forensic examination establishes, to a reasonable degree of "
                "scientific certainty, that the victim sustained a minimum of four "
                "incised wounds delivered by a folding box cutter of the class of "
                "Item 001, and that the weapon was subsequently discarded in the waste "
                "skip in Zone C.",
                "The male DNA profile recovered from the blade housing of Item 001 "
                "constitutes an identification-level association with the individual "
                "responsible for the safe intrusion and, when combined with the toolmark, "
                "transfer and digital findings, places a specific employee at the scene "
                "within the estimated window of death.",
                "The findings are consistent across all eight exhibits and are not "
                "dependent on any single item. No exculpatory forensic result was "
                "identified. The physical, digital and testimonial evidence is mutually "
                "corroborating and the case is considered forensically complete.",
            ]),
        ],
    },
    {
        "id": "FC-2026-002",
        "title": "Ransomware Infiltration of a Regional Hospital Network",
        "category": "Cybercrime and Digital Evidence",
        "status": "Closed - Attributed to an external organised actor; remediation complete",
        "sections": [
            ("Case Background", [
                "At 02:14 hrs on 7 April 2026, the information technology duty officer "
                "of a 420-bed regional hospital reported that clinical workstations on "
                "two wards had become unresponsive and that files on a shared drive were "
                "opening with a modified extension. By 03:05 hrs the hospital's "
                "electronic document management system and two radiology viewers were "
                "unavailable. The incident was reported to the national cyber incident "
                "response team at 03:41 hrs and a forensic acquisition team attended "
                "on site at 05:20 hrs.",
                "The hospital operates a mixed estate of 1,180 endpoints, a legacy "
                "virtualisation cluster and a federated identity service. Patient care "
                "was placed on diversion for nine hours; no clinical harm was reported.",
            ]),
            ("Incident Description", [
                "The initial foothold was established at 21:38 hrs on 6 April through a "
                "remote desktop service exposed to the internet on a server used for "
                "vendor support, authenticated with a service account that had not had "
                "its credential rotated in nineteen months.",
                "Between 21:38 and 01:52 hrs the actor performed discovery, escalated to "
                "domain administrator, enumerated file shares and staged archive "
                "utilities. At 01:52 hrs a Group Policy Object was created that "
                "deployed the ransomware binary to 963 endpoints. Encryption began at "
                "02:09 hrs and completed on the affected shares at 02:47 hrs.",
                "A ransom note was written to every encrypted share and to the root of "
                "each affected workstation. Two backup servers were targeted specifically "
                "and their snapshots deleted before encryption commenced.",
            ]),
            ("Crime Scene Details", [
                "In a cyber incident the 'scene' is a set of logical and physical "
                "locations. Four were defined: Scene 1, the exposed vendor-support "
                "server; Scene 2, the domain controller; Scene 3, the two backup "
                "servers; and Scene 4, the network boundary, represented by firewall, "
                "proxy and DNS logs.",
                "Volatility sequencing was applied, capturing the most volatile evidence "
                "first: process and network state, memory, then disk. Physical access to "
                "the data centre was restricted to two accredited engineers with a "
                "contemporaneous entry log.",
                "No physical scene existed at the hospital itself beyond the rack "
                "positions of the affected hosts, which were photographed with asset "
                "labels visible before any cable was disconnected.",
            ]),
            ("Evidence Collected", [
                "Item 101 - A full physical memory image (128 GB) of the exposed "
                "vendor-support server, acquired with a hardware write-blocker.",
                "Item 102 - A verified disk image of the same server (1.8 TB, two volumes).",
                "Item 103 - A memory image and disk image of the primary domain controller.",
                "Item 104 - Thirty days of firewall, proxy, authentication and DNS logs "
                "exported in their native format with hash manifests.",
                "Item 105 - Fourteen encrypted file samples and two ransom note samples "
                "from different shares.",
                "Item 106 - The Group Policy Object export and SYSVOL replication log.",
                "Item 107 - Two deleted VSS snapshot files recovered from the backup "
                "servers.",
                "Item 108 - A network capture of 4.2 GB spanning 01:40 to 03:10 hrs "
                "taken at the core switch span port.",
                "Item 109 - The vendor-support application configuration file showing a "
                "hard-coded credential.",
            ]),
            ("Forensic Examination Required", [
                "1. Memory forensics to recover injected code, command-and-control "
                "artifacts, credentials in cleartext and process ancestry.",
                "2. Disk forensics to recover the ransomware binary, the loader, "
                "lateral-movement tooling and deleted shadow copies.",
                "3. Malware static and dynamic analysis to determine family, capability "
                "and key-management design.",
                "4. Log correlation across authentication, firewall, proxy and DNS to "
                "reconstruct the intrusion timeline.",
                "5. Network capture analysis to identify the exfiltration channel and "
                "measure the volume of data removed.",
                "6. Ransom note and encryption routine analysis to assess recoverability "
                "and to determine whether a key server was reachable.",
                "7. Attribution analysis of tooling, infrastructure and operator "
                "tradecraft against known actor sets.",
            ]),
            ("Investigation Procedure", [
                "The incident response followed the four-phase model: preparation, "
                "detection and analysis, containment/eradication/recovery, and "
                "post-incident activity. An evidence register was opened at first "
                "attendance and every acquisition was hash-verified at the point of "
                "capture.",
                "All acquisitions used write-blocking hardware. Memory was captured "
                "before any disk operation to preserve volatile artifacts. Two "
                "independent verified copies of each image were produced; the originals "
                "were sealed and stored in a climate-controlled evidence safe.",
                "Containment was achieved by isolating the affected VLANs at the "
                "switch rather than powering hosts down, preserving volatile evidence "
                "for acquisition. Eradication involved a full forest-wide credential "
                "reset and rebuild of the domain controller from a known-good baseline.",
                "Chain of custody was recorded for every item, and all analysis was "
                "performed on working copies so that the master images remained "
                "unmodified throughout.",
            ]),
            ("Tools and Techniques Used", [
                "Volatility 3 and Rekall for memory analysis; WinDbg and YARA rules "
                "for structure and signature identification.",
                "FTK Imager, Autopsy and X-Ways for disk imaging and file-system "
                "forensics; VSS artifact parsing for shadow-copy recovery.",
                "Flare VM and an isolated Windows sandbox for dynamic analysis with "
                "network simulation to observe beaconing without real egress.",
                "Zeek and tshark for pcap analysis; Suricata for signature detection "
                "across the captured traffic.",
                "Elastic SIEM and Kusto-style query correlation for timeline "
                "reconstruction across 41 million log records.",
                "Hashing with SHA-256 and SHA-512 at acquisition and before every "
                "analysis step to prove working-copy integrity.",
            ]),
            ("Forensic Findings", [
                "Memory analysis recovered the loader and a reflective DLL injectable "
                "into svchost.exe. Process ancestry established the chain: "
                "rdpinit.exe -> cmd.exe -> powershell.exe -> the loader. A Kerberos "
                "ticket-granting-ticket for the service account was present in cleartext "
                "in the process heap.",
                "Disk analysis recovered the ransomware binary, an AES-256-CBC "
                "implementation with per-file keys wrapped by an RSA-4096 public key, "
                "and the deleted VSS snapshots confirming deliberate destruction of "
                "recovery points.",
                "Static analysis identified the family as a known double-extortion "
                "variant. The sample did not contain a kill switch and did not "
                "self-delete, which allowed full recovery of the binary.",
                "Dynamic analysis confirmed the malware beacons over DNS using "
                "TXT-record encoding to a domain registered eleven days before the "
                "attack through a privacy-protection registrar.",
                "Log correlation established the full timeline: successful remote "
                "desktop authentication at 21:38 hrs from a hosting-provider address "
                "range, local account creation at 22:04 hrs, DCSync-style replication "
                "at 23:47 hrs, and the Group Policy deployment at 01:52 hrs.",
                "Pcap analysis identified 6.4 GB egress over HTTPS to a cloud storage "
                "provider between 00:12 and 01:44 hrs, consistent with double-extortion "
                "data theft preceding encryption.",
                "The hard-coded credential in Item 109 matched the service account "
                "used for initial access, establishing the initial-access vector "
                "without the need for a phishing component.",
            ]),
            ("Evidence Analysis", [
                "The evidence supports a premeditated, resource-enabled intrusion "
                "rather than opportunistic crime: nineteen-month-old credential, "
                "staged tooling, deliberate destruction of backups, pre-registered "
                "command-and-control infrastructure and a six-hour dwell period before "
                "encryption.",
                "The sequence demonstrates operator discipline - discovery and "
                "persistence preceded action-on-objectives, and data theft preceded "
                "encryption by approximately ninety minutes, which is the defining "
                "behaviour of double-extortion.",
                "The absence of a phishing lure or malicious email eliminates the "
                "most common initial-access vector and points squarely at the exposed "
                "remote desktop service, a preventable architectural weakness.",
                "Attribution confidence is assessed as moderate. Infrastructure and "
                "tradecraft are consistent with an organised criminal service, but "
                "attribution to a named group would require evidence beyond the "
                "technical artifacts available and none was obtained.",
                "All images were hash-verified before and after analysis; the "
                "recorded SHA-256 values matched on every occasion, confirming that "
                "no working copy was altered during examination.",
            ]),
            ("Conclusion", [
                "The intrusion was enabled by an internet-exposed remote desktop "
                "service authenticated with a long-unchanged service credential. The "
                "actor achieved domain administrator within two hours and nine minutes, "
                "staged 6.4 GB of data, destroyed recovery snapshots and encrypted 963 "
                "endpoints.",
                "No ransom was paid. Restoration was completed from offline backups "
                "retained outside the affected domain, and full service was recovered "
                "within thirty-one hours of first attendance.",
                "The forensic evidence is complete and internally consistent across "
                "memory, disk, log and network sources. Recommended corrective actions "
                "were issued: removal of internet-exposed remote services, enforced "
                "ninety-day credential rotation, tiered administration, immutable "
                "offline backups and DNS egress monitoring.",
            ]),
        ],
    },
    {
        "id": "FC-2026-003",
        "title": "Deleted Message Recovery in an Extortion Investigation",
        "category": "Mobile Phone Forensic Investigation",
        "status": "Closed - Suspect charged; handset evidence admitted",
        "sections": [
            ("Case Background", [
                "A 29-year-old reporting party alleged that between November 2025 and "
                "February 2026 they had been subjected to a sustained extortion campaign "
                "in which an unknown correspondent threatened to distribute intimate "
                "images unless payments were made. Eleven payments totalling 18,600 "
                "units were made through a peer-to-peer payment application.",
                "A suspect device was seized under warrant from a residential address "
                "on 3 March 2026. The device was a 2024-model smartphone with a "
                "six-digit numeric lock. The device was powered on at seizure and "
                "seized in an airplane-mode, Faraday-shielded container to prevent "
                "remote wipe.",
            ]),
            ("Incident Description", [
                "The reporting party's account described correspondence originating "
                "from a messaging application account registered to a prepaid SIM, "
                "later linked to the suspect device.",
                "The suspect denied all contact and stated the device belonged to a "
                "family member and that he had never used the messaging application. "
                "Examination was therefore directed at establishing application "
                "presence, account binding, message content, deletion history and "
                "geolocation corroboration.",
            ]),
            ("Crime Scene Details", [
                "There was no physical crime scene. The 'scene' for this "
                "investigation was the logical contents of the seized handset and its "
                "associated cloud account, together with the payment platform records "
                "obtained by production order.",
                "The device was received in the digital forensics laboratory at 11:42 "
                "hrs on 3 March 2026 with the seal intact and the Faraday container's "
                "battery indicator showing 94 per cent charge. Seizure photographs, "
                "seal numbers and receiving officer details were recorded on the "
                "exhibit label before the container was opened.",
                "Handling was restricted to two accredited examiners. Gloves were worn "
                "and the device was not charged with an unverified cable; a "
                "laboratory-supplied, function-tested cable was used.",
            ]),
            ("Evidence Collected", [
                "Item 201 - The seized smartphone, with a laboratory-supplied SIM "
                "removed and bagged separately.",
                "Item 202 - The subscriber identity module (SIM) card removed from "
                "Item 201.",
                "Item 203 - A full file-system extraction of Item 201 (forensic image, "
                "64 GB logical, 128 GB physical).",
                "Item 204 - A logical extraction of the messaging application database "
                "including WAL and SHM files.",
                "Item 205 - Cloud account backup obtained under production order, "
                "delivered as a 3.1 GB encrypted archive with an index manifest.",
                "Item 206 - Baseband and modem log captured during a controlled "
                "network attachment.",
                "Item 207 - Payment platform transaction records for the reporting "
                "party and the suspect account, obtained by production order.",
                "Item 208 - Tower connection records for the suspect SIM covering "
                "1 November 2025 to 3 March 2026.",
            ]),
            ("Forensic Examination Required", [
                "1. Recovery of deleted messaging-application records including "
                "soft-deleted rows, WAL residue and cache fragments.",
                "2. Identification of the application account identifier bound to the "
                "device and its registration telephone number.",
                "3. Recovery of media attachments, their hashes and their creation "
                "metadata.",
                "4. Extraction of geolocation artifacts: Wi-Fi cache, cell tower "
                "history, application location shares and timezone drift.",
                "5. Examination of payment application records for recipient "
                "identifiers matching the reporting party's payment history.",
                "6. Analysis of the baseband log to confirm device presence at "
                "relevant cell sites.",
                "7. Determination of whether a remote-wipe or anti-forensic "
                "application was installed and whether it had been activated.",
            ]),
            ("Investigation Procedure", [
                "The device was examined first in a non-intrusive mode: photographing "
                "the lock screen, recording the battery level and capturing the "
                "international mobile equipment identity and subscriber identity "
                "without unlocking.",
                "A full file-system extraction was obtained using a validated "
                "extraction tool with the device's own debug interface disabled. Where "
                "the tool could not produce a full physical image, a file-system "
                "extraction plus targeted database acquisition was used and the "
                "limitation was recorded in the examination notes.",
                "Deleted record recovery was performed on a working copy of the "
                "database. The original database files were never opened in a "
                "production application, and their SHA-256 hashes were recorded before "
                "and after examination.",
                "The cloud backup was decrypted under a lawful authority and examined "
                "separately so that cloud-sourced records could be distinguished from "
                "device-resident records.",
                "Every recovered record was cross-checked against an independent "
                "source - payment records, tower records or the reporting party's own "
                "device - before it was treated as probative.",
            ]),
            ("Tools and Techniques Used", [
                "Cellebrite UFED 4PC with Physical Analyzer for extraction, decoding "
                "and timeline construction; Magnet AXIOM as an independent second tool "
                "for validation of recovered records.",
                "SQLite forensic examination with WAL/SHM parsing, free-page carving "
                "and record-header analysis for deleted row recovery.",
                "Hash comparison using SHA-256 against known application database "
                "schemas to identify unallocated fragments.",
                "Baseband log decoding with a vendor-specific parser; cell-site "
                "mapping with a propagation model and drive-test calibration.",
                "Wi-Fi access-point cache parsing and BSSID geolocation against a "
                "reference database.",
                "Time-baseline analysis to correct for device timezone changes and "
                "clock drift between the device, the network and the cloud backup.",
            ]),
            ("Forensic Findings", [
                "The messaging application was present and had been used. The account "
                "identifier recovered from the application's local store was bound to "
                "the subscriber identity of Item 202, contradicting the suspect's "
                "statement that he had never used the application.",
                "Deleted record recovery returned 4,118 recoverable message rows, of "
                "which 286 contained content matching the reporting party's description "
                "of the extortion correspondence. Message identifiers in the recovered "
                "rows aligned with identifiers present in the reporting party's own "
                "device, providing a two-sided match.",
                "Eleven payment confirmations were recovered from the payment "
                "application cache with recipient identifiers matching those in "
                "Item 207 exactly.",
                "Geolocation artifacts placed the device at the suspect's residential "
                "address during ninety-four per cent of the correspondence period, "
                "and at a cell site 1.2 km from the reporting party's workplace on "
                "two dates on which contact was made.",
                "Media attachment analysis recovered three images whose SHA-256 "
                "values matched images independently held by the reporting party, "
                "confirming the same media were present on both devices.",
                "No anti-forensic or remote-wipe application was found installed. A "
                "partial factory-reset attempt was identified in the usage statistics, "
                "initiated at 04:12 hrs on 3 March 2026 - approximately two hours "
                "before the warrant was executed - but it did not complete.",
                "The baseband log confirmed the device attached to the network at the "
                "cell sites recorded in Item 208 at the relevant times.",
            ]),
            ("Evidence Analysis", [
                "The recovery of deleted messages alone would have been insufficient; "
                "the strength of the case lies in the convergence of four independent "
                "data sources - the local application store, the reporting party's "
                "device, the payment platform records and the cellular network records.",
                "The two-sided message identifier match is the critical finding. It "
                "establishes that the same conversation existed on both devices, which "
                "cannot be explained by coincidence or by another user of the handset.",
                "The partial factory-reset attempt shortly before execution of the "
                "warrant is significant. It was incomplete, so no data was destroyed, "
                "but the timing is inconsistent with the suspect's account that the "
                "device was used by someone else.",
                "The limitation of the examination must be recorded: a full physical "
                "image was not obtainable on this device model with the tools "
                "available, so some unallocated space could not be examined. This "
                "limitation does not affect the recovered records, which were "
                "corroborated independently.",
                "Working-copy integrity was maintained throughout. Recorded and "
                "recomputed SHA-256 values for all database files matched at every "
                "stage of examination.",
            ]),
            ("Conclusion", [
                "The forensic examination recovers deleted correspondence matching the "
                "reporting party's account, binds the messaging application account to "
                "the suspect's subscriber identity, corroborates eleven payments "
                "through independent platform records, and places the device at the "
                "suspect's address throughout the campaign.",
                "The findings directly contradict the suspect's statement. No "
                "exculpatory forensic result was identified.",
                "The examination was conducted on working copies, all transfers were "
                "recorded in the continuity log, and the integrity of every examined "
                "file was verified by SHA-256 and SHA-512 before and after analysis. "
                "The digital evidence is admissible and the case is forensically "
                "complete subject to the stated tooling limitation.",
            ]),
        ],
    },
    {
        "id": "FC-2026-004",
        "title": "Embezzlement Through Fictitious Vendor Accounts",
        "category": "Financial Fraud Investigation",
        "status": "Closed - Referred for prosecution; funds partially recovered",
        "sections": [
            ("Case Background", [
                "An internal audit at a mid-sized logistics company identified a "
                "steady rise in accounts-payable disbursements to vendors with no "
                "corresponding delivery records. The anomaly was raised on 19 January "
                "2026 after a warehouse supervisor queried a delivery note for goods "
                "that had never arrived.",
                "The company engaged a forensic accounting team supported by digital "
                "forensics. The period under examination ran from April 2024 to "
                "January 2026, covering 2,914 vendor payments across nineteen months.",
            ]),
            ("Incident Description", [
                "Analysis identified a cluster of seven vendor accounts that shared "
                "bank routing characteristics, postal addresses and approval patterns. "
                "Payments to these vendors were consistently just below the 10,000-unit "
                "approval threshold that required a second authoriser.",
                "Over nineteen months, 148 invoices from the seven vendors totalled "
                "1,412,880 units. None were supported by a goods-received note, a "
                "delivery signature or a warehouse intake record.",
                "Approval of the invoices was performed using the credentials of a "
                "senior accounts-payable officer whose digital actions were later "
                "examined in detail.",
            ]),
            ("Crime Scene Details", [
                "The examination covered four logical scenes: Scene 1, the enterprise "
                "resource planning (ERP) system and its application database; Scene 2, "
                "the accounts-payable officer's corporate workstation and mailbox; "
                "Scene 3, the company's bank records obtained by consent; and Scene 4, "
                "the vendor onboarding module.",
                "All systems were placed under legal hold on 20 January 2026. No "
                "record was permitted to age out of retention, and mailbox retention "
                "policies were suspended before any export was taken.",
                "The workstation was acquired at the premises with the user present "
                "and was not permitted to shut the machine down; a live acquisition "
                "was performed to capture encrypted volumes before any power event.",
            ]),
            ("Evidence Collected", [
                "Item 301 - A forensic image of the accounts-payable officer's "
                "workstation (1 TB solid-state drive), acquired with write-blocking.",
                "Item 302 - A full mailbox export (PST and EML) for the officer and "
                "two colleagues, exported under legal hold.",
                "Item 303 - The ERP accounts-payable database export with transaction "
                "log, covering April 2024 to January 2026.",
                "Item 304 - Vendor master file history including every create, amend "
                "and approval event with user and timestamp.",
                "Item 305 - Bank statements for the company operating account and "
                "seventeen vendor accounts, obtained by consent.",
                "Item 306 - Approval workflow configuration and the full audit trail "
                "of threshold changes.",
                "Item 307 - Building access-control records for the finance floor "
                "covering the period.",
                "Item 308 - Ninety-four questioned invoices in native and scanned form.",
                "Item 309 - Goods-received note system export demonstrating the "
                "absence of intake records for the questioned deliveries.",
            ]),
            ("Forensic Examination Required", [
                "1. Forensic accounting reconstruction of every payment to the seven "
                "vendor accounts, reconciling invoice to approval to disbursement.",
                "2. Digital examination of Item 301 for spreadsheet artifacts, "
                "removable-media use, and evidence of credential handling.",
                "3. Email analysis of Item 302 for vendor correspondence, instructions "
                "and any evidence of coercion or external direction.",
                "4. ERP log analysis of Item 303 and Item 304 to establish who created "
                "the vendors and who approved the invoices.",
                "5. Bank record analysis of Item 305 to trace the flow of funds and "
                "identify ultimate beneficiaries.",
                "6. Document examination of Item 308 for alteration, inconsistent "
                "formatting and metadata inconsistency.",
                "7. Access-control comparison of Item 307 against ERP logon times to "
                "establish physical presence at each approval event.",
            ]),
            ("Investigation Procedure", [
                "A data-driven approach was taken: the entire accounts-payable ledger "
                "was loaded and subjected to Benford's Law analysis, duplicate-invoice "
                "detection, vendor-bank clustering and threshold-proximity analysis "
                "before any individual was identified.",
                "Statistical outliers were then tested against documentary evidence. "
                "Only where a payment lacked a goods-received note was it classified "
                "as questioned, which produced a defensible population of 148 invoices.",
                "Digital evidence was acquired with write-blocking and hash "
                "verification. Live acquisition was used where full-disk encryption "
                "would otherwise have prevented access, and the live acquisition "
                "method was documented contemporaneously.",
                "The investigation separated verified findings from hypotheses at "
                "every stage: statistical anomaly was treated as an indicator requiring "
                "documentary corroboration, never as proof on its own.",
                "All evidence transfers were recorded in a continuity register and "
                "each exhibit was verified against its recorded hash before analysis.",
            ]),
            ("Tools and Techniques Used", [
                "ACL Analytics and bespoke Python scripting for ledger-wide anomaly "
                "detection, including Benford's Law first-digit testing and "
                "threshold-proximity clustering.",
                "FTK Imager and Autopsy for workstation imaging and artifact "
                "recovery; Registry and Shimcache parsing for removable-device history.",
                "Microsoft Purview and Nuix for mailbox processing, email threading "
                "and near-duplicate detection across 61,000 messages.",
                "SQL forensic analysis of the ERP transaction log with temporal "
                "correlation against access-control records.",
                "Chain-tracing of bank flows across seventeen accounts with "
                "consolidation analysis to identify beneficial ownership.",
                "Questioned-document examination with a video spectral comparator "
                "and metadata analysis of native invoice files.",
                "SHA-256 and SHA-512 hashing at acquisition and before each "
                "analysis stage to establish working-copy integrity.",
            ]),
            ("Forensic Findings", [
                "The seven vendor accounts were created within a nine-day window in "
                "April 2024, all from the same workstation session, and all using a "
                "vendor onboarding form that bypassed the secondary verification "
                "requirement because the threshold configuration had been changed "
                "eleven days earlier.",
                "Approval of all 148 questioned invoices was performed under the "
                "credentials of the accounts-payable officer. Access-control records "
                "place that officer's badge inside the finance floor within four "
                "minutes of every approval event, establishing physical presence and "
                "excluding remote or stolen-credential theories.",
                "Email analysis recovered no evidence of external direction or "
                "coercion. Correspondence concerning the vendors was initiated by the "
                "officer and used personal webmail addresses inconsistent with the "
                "vendors' onboarding contact details.",
                "Bank tracing established that funds moved from each vendor account "
                "to two beneficiary accounts within forty-eight hours of receipt, and "
                "from those accounts to a single investment vehicle. Of the "
                "1,412,880 units taken, 611,400 units remained recoverable at the "
                "date of the report.",
                "Removable-device analysis identified 214 file copies to a USB mass "
                "storage device on dates immediately preceding each batch approval.",
                "Document examination of the 94 scanned invoices found consistent "
                "scanner artifacts across all of them, indicating they were produced "
                "in a single batch rather than received independently from seven "
                "vendors.",
                "No goods-received note exists for any questioned delivery, confirmed "
                "by a complete export of the intake system for the period.",
            ]),
            ("Evidence Analysis", [
                "The case rests on the absence of consideration. Every questioned "
                "payment lacks the operational record that a genuine delivery would "
                "generate, and this absence was verified against a complete system "
                "export rather than inferred.",
                "The threshold change eleven days before the first vendor creation is "
                "the pivotal preparatory act. It converted a controlled process into "
                "one permitting single-actor approval, and the change was made under "
                "the same credentials later used for the approvals.",
                "Physical presence evidence from access control removes the most "
                "common alternative explanation - that credentials were used by "
                "another person - and does so for every one of the 148 approval "
                "events.",
                "Statistical indicators were used only to select the population for "
                "documentary testing. Benford's Law flagged the accounts-payable "
                "ledger as unusual, but the conclusion rests on the documentary "
                "absence of delivery, not on the statistics.",
                "Working-copy integrity was maintained for all digital exhibits; "
                "recorded and recomputed hashes matched at every stage.",
            ]),
            ("Conclusion", [
                "The forensic accounting and digital examination establishes that 148 "
                "invoices from seven fictitious vendor accounts were approved using the "
                "credentials of a single accounts-payable officer who was physically "
                "present at each approval, that no goods were delivered against any of "
                "them, and that 1,412,880 units were disbursed and transferred onward "
                "to a single investment vehicle.",
                "The scheme was enabled by a deliberate change to the approval "
                "threshold and by the creation of seven vendors that bypassed "
                "secondary verification.",
                "611,400 units remain recoverable through asset tracing. The evidence "
                "is complete, internally consistent and independently corroborated "
                "across accounting, digital, documentary and banking sources.",
            ]),
        ],
    },
    {
        "id": "FC-2026-005",
        "title": "Latent Fingerprint Identification on a Safe Burglary",
        "category": "Fingerprint Identification",
        "status": "Closed - Suspect identified and charged; exhibit integrity verified",
        "sections": [
            ("Case Background", [
                "Between 02:00 and 04:30 hrs on 22 February 2026, an office on the "
                "second floor of a commercial building was entered and a wall-mounted "
                "safe was opened. Approximately 24,000 units in cash and a quantity of "
                "jewellery were removed. The building's alarm was found to have been "
                "disarmed with a valid code.",
                "The occupants of the office were the only two staff holding the alarm "
                "code. Both provided elimination samples. The safe door bore several "
                "ridge-detail deposits visible to the naked eye under oblique lighting.",
            ]),
            ("Incident Description", [
                "Entry was gained through a rear fire door whose lock showed no tool "
                "damage; the door was opened with a key. The office was otherwise "
                "undisturbed apart from the safe, whose dial showed fresh scratching "
                "and whose hinge pins had been removed and replaced.",
                "The alarm was disarmed at 02:17 hrs and re-armed at 04:11 hrs with "
                "the same valid code, indicating the offender had legitimate knowledge "
                "of the code or obtained it from a location within the premises.",
                "No property other than the safe contents was taken, and no personal "
                "items were disturbed, which suggested the offender knew what was in "
                "the safe.",
            ]),
            ("Crime Scene Details", [
                "The scene was sealed at 06:40 hrs when the cleaner raised the alarm. "
                "First forensic attendance was at 07:55 hrs, approximately three hours "
                "and twenty-five minutes after the offender left.",
                "The office was climate controlled at 21 degrees Celsius with a "
                "relative humidity of 44 per cent, conditions favourable to the "
                "persistence of latent deposits on smooth painted metal.",
                "Processing proceeded from least intrusive to most intrusive: visual "
                "examination under oblique light, then chemical enhancement, then "
                "powder development. The safe door, dial, hinge pins, fire-door handle "
                "and alarm keypad were each processed separately and photographed "
                "before and after development.",
                "Twenty-one numbered markers were placed and a single entry path was "
                "maintained. Two officers' prints were recovered from the door frame "
                "and eliminated against their contemporaneous attendance record.",
            ]),
            ("Evidence Collected", [
                "Item 401 - A gelatin lift of a latent print recovered from the safe "
                "door, 4.2 cm from the dial.",
                "Item 402 - A gelatin lift of a partial print from the safe dial.",
                "Item 403 - A lift from the fire-door internal handle.",
                "Item 404 - A lift from the alarm keypad, keys 3, 7 and 9.",
                "Item 405 - The removed hinge pins, bagged as a single exhibit.",
                "Item 406 - The alarm system's event log exported natively with a "
                "hash manifest.",
                "Item 407 - Inked exemplar impressions (ten fingers, two thumbs and "
                "both palms) from the two code-holding staff members as elimination "
                "samples.",
                "Item 408 - The office's key register and a duplicate-key inventory.",
                "Item 409 - Nineteen latent lift photographs with scales, taken before "
                "the lifts were removed from the scene.",
            ]),
            ("Forensic Examination Required", [
                "1. Enhancement and development of all latent deposits on Items 401 "
                "to 404 using methods appropriate to the substrate.",
                "2. Friction-ridge analysis and comparison of developed prints against "
                "the elimination prints of Item 407 and against the tenprint database.",
                "3. ACE-V examination (Analysis, Comparison, Verification, "
                "Evaluation) with an independent second examiner.",
                "4. Toolmark and trace examination of Item 405 to determine whether "
                "the hinge pins were removed with a tool and whether that tool left "
                "characteristics.",
                "5. Digital examination of Item 406 to establish the exact alarm "
                "event sequence.",
                "6. Examination of Item 408 for missing or duplicated keys.",
            ]),
            ("Investigation Procedure", [
                "The scene was held for nine hours. All latent development was "
                "photographed in place with a scale before any lift was taken, so "
                "that the original position of every deposit remains documented even "
                "after the lift is removed.",
                "Each lift was uniquely numbered, sealed and entered into the "
                "continuity register. Lifts were stored flat in a controlled "
                "environment to prevent curling and abrasion of the developed ridge "
                "detail.",
                "Comparison followed the ACE-V methodology. The first examiner "
                "performed analysis and comparison independently; a second examiner, "
                "who had not seen the first examiner's conclusion, performed the "
                "verification. Agreement between the two examiners was required before "
                "any identification could be reported.",
                "The tenprint search was run only after the comparison against the "
                "local elimination prints had been completed, so that an elimination "
                "could never be mistaken for an identification.",
                "Every exhibit was verified against its recorded SHA-256 hash before "
                "and after examination.",
            ]),
            ("Tools and Techniques Used", [
                "Oblique and collimated lighting with a fiber-optic light guide for "
                "non-contact visualization before any development.",
                "Cyanoacrylate (superglue) fuming in a controlled chamber with "
                "rhodamine 6G post-treatment for non-porous surfaces.",
                "Magnetic powder and aluminium powder development for the painted "
                "metal and plastic substrates.",
                "Ninhydrin and DFO for the porous hinge-pin packaging and the "
                "paper-based exhibit backing.",
                "Gelatin lift recovery with subsequent adhesive-backed mounting.",
                "Comparison microscopy with a stereo microscope at 6x to 40x "
                "magnification.",
                "Automated fingerprint identification system search with manual "
                "verification; SEM-EDX for elemental analysis of powder residue.",
            ]),
            ("Forensic Findings", [
                "Item 401 developed a high-quality print of a right thumb with "
                "sufficient ridge detail for comparison: 24 points of correspondence "
                "were identified with no unexplained discrepancies.",
                "Item 402 developed a partial print of the same digit in a different "
                "orientation, consistent with the dial being turned by the same hand. "
                "Twelve points of correspondence were identified.",
                "Item 403 developed an index finger print that did not match the "
                "elimination prints of either code-holding staff member.",
                "Item 404 developed three partial deposits; two were of insufficient "
                "quality for comparison and one matched the right thumb of Item 401 "
                "in ridge flow, though it was too partial to add independent points.",
                "The ACE-V process produced concurrent agreement between both "
                "examiners on the identification of the right thumb from Item 401. "
                "The evaluation was recorded as identification supported by 24 "
                "corresponding points with no unexplained differences.",
                "A tenprint database search returned a candidate record. Manual "
                "verification against the original tenprint confirmed the match; the "
                "candidate's elimination prints were subsequently obtained and did "
                "not explain any of the recovered deposits.",
                "Item 405 hinge pins showed toolmark striations consistent with a "
                "flat-bladed implement and no sign of forced deformation, consistent "
                "with controlled removal.",
                "Item 406 shows disarming at 02:17:44 hrs and re-arming at 04:11:09 "
                "hrs, both with a valid code entered correctly on the first attempt.",
                "Item 408 shows one duplicate key unaccounted for since a staff "
                "change seven months prior.",
            ]),
            ("Evidence Analysis", [
                "The identification rests on 24 points of correspondence with no "
                "unexplained discrepancies, verified independently by a second "
                "examiner who had no knowledge of the first examiner's conclusion. "
                "This exceeds the operational threshold applied by the laboratory and "
                "is supported by the concordant partial from the dial.",
                "The presence of the same digit on the safe door and on the dial is "
                "mechanistically coherent: the door print is positioned for leverage "
                "and the dial print is oriented for rotation. This coherence supports "
                "the interpretation that the prints were deposited during the opening "
                "of the safe rather than on an incidental contact.",
                "The elimination prints exclude both staff members who held the alarm "
                "code, which redirects the investigation to the unaccounted duplicate "
                "key and to the possibility that the code was disclosed.",
                "The alarm log independently places the offender inside the office "
                "for one hour and fifty-four minutes, a duration consistent with "
                "controlled manipulation of the safe rather than a hurried snatch.",
                "No print was recovered from the fire-door exterior, which is "
                "consistent with key use and with the door being opened from inside "
                "after entry.",
                "All lifts were photographed in situ before removal, so the spatial "
                "relationship of every deposit to the safe is preserved independently "
                "of the physical lift. Hash verification confirmed no exhibit was "
                "altered during examination.",
            ]),
            ("Conclusion", [
                "A latent print of the right thumb was recovered from the safe door "
                "and identified to an individual with 24 points of correspondence and "
                "no unexplained discrepancies, independently verified by a second "
                "examiner under the ACE-V methodology.",
                "A concordant partial from the dial and a separate index-finger "
                "deposit from the fire door exclude both legitimate code holders and "
                "corroborate the presence of an unidentified third party.",
                "The alarm log, toolmark findings on the hinge pins and the "
                "unaccounted duplicate key provide a coherent account of entry and "
                "opening. No exculpatory forensic result was identified.",
                "The case is forensically complete. All exhibits were processed "
                "under a documented continuity record and all working copies were "
                "verified by SHA-256 and SHA-512 against their recorded values.",
            ]),
        ],
    },
    {
        "id": "FC-2026-006",
        "title": "Blunt-Force Trauma Reconstruction in a Domestic Homicide",
        "category": "Bloodstain Pattern Analysis",
        "status": "Closed - Conviction recorded; forensic evidence admitted without challenge",
        "sections": [
            ("Case Background", [
                "Emergency services were called to a residential address at 19:48 hrs "
                "on 9 May 2026 following a report of an unresponsive person. A "
                "41-year-old occupant was found deceased in the lounge. A 38-year-old "
                "co-occupant was present at the address and was arrested at the scene.",
                "The scene displayed extensive bloodstaining across two walls, the "
                "carpet, a ceiling rose and the victim's clothing. A wooden baseball "
                "bat was recovered from the adjacent kitchen.",
            ]),
            ("Incident Description", [
                "Post-mortem examination established the cause of death as "
                "craniocerebral injuries due to blunt force trauma, with six "
                "defects to the skull consistent with a cylindrical implement. "
                "Time of death was estimated at between 17:30 and 19:00 hrs.",
                "The pattern and distribution of bloodstaining indicated the victim "
                "was upright at the start of the assault and moved to a supine "
                "position during it. The ceiling and upper wall staining indicated "
                "an implement raised above shoulder height at the moment of "
                "retraction.",
                "The reconstruction task was to establish the number of blows, the "
                "relative positions of victim and assailant, the sequence of events "
                "and whether any stain was inconsistent with the account given.",
            ]),
            ("Crime Scene Details", [
                "The scene was held for twenty-six hours. The lounge measured 4.8 m "
                "by 3.6 m with a 2.6 m ceiling. Staining was documented across three "
                "surfaces: the north wall, the east wall and the carpet, plus a "
                "ceiling rose and the skirting board.",
                "All stains were documented before any collection. Each stain was "
                "numbered, photographed with a scale at perpendicular incidence, "
                "measured for width and length, and its position recorded relative to "
                "two fixed datum marks on the skirting board.",
                "The ceiling was documented using a mirror and an elevated platform "
                "to avoid contaminating the surface. The baseball bat was photographed "
                "in situ before recovery.",
                "The scene was kept dry throughout; no cleaning had occurred and no "
                "water-based cleanup attempt was evident, which preserved stain "
                "edges for accurate measurement.",
            ]),
            ("Evidence Collected", [
                "Item 501 - Ninety-four individually numbered bloodstain lifts and "
                "swabs from the north wall, east wall and ceiling.",
                "Item 502 - The carpet section beneath the victim's head, cut and "
                "bagged as a single exhibit.",
                "Item 503 - The wooden baseball bat with visible staining to the "
                "barrel end.",
                "Item 504 - The victim's clothing (shirt and trousers), collected "
                "wet and packaged to prevent degradation.",
                "Item 505 - The suspect's clothing (hoodie and footwear) seized at "
                "arrest.",
                "Item 506 - Ninety-four scale photographs of stains in situ with "
                "datum references.",
                "Item 507 - A blood swab from an apparently unrelated kitchen "
                "doorframe, retained as a control.",
                "Item 508 - Reference blood samples from the victim and the suspect "
                "obtained post-mortem and under warrant respectively.",
            ]),
            ("Forensic Examination Required", [
                "1. Classification of every stain as passive, cast-off, transfer or "
                "impact spatter, with directionality determination.",
                "2. Back-calculation of impact angle from stain ellipticity for all "
                "eligible stains.",
                "3. Origin determination for impact spatter areas using the "
                "string-and-protractor method and three-dimensional reconstruction.",
                "4. Estimation of the minimum number of blows from cast-off arc "
                "counts.",
                "5. DNA profiling of Item 501 to Item 505 to attribute each stain "
                "family to a contributor.",
                "6. Comparison of Item 503 against the wound morphology and against "
                "the pattern of staining on the barrel.",
                "7. Analysis of Item 504 and Item 505 for cast-off and transfer "
                "deposits consistent with participation in the assault.",
            ]),
            ("Investigation Procedure", [
                "The reconstruction began with stain classification before any "
                "hypothesis was formed. Each stain was classified on its own "
                "characteristics, and the classification was recorded independently of "
                "any narrative, to prevent the reconstruction from being shaped by the "
                "suspect's account.",
                "Only after classification were stains grouped into patterns, and only "
                "then were origins calculated. Origin determination used at least "
                "twenty stains per area to constrain the convergence point.",
                "The suspect's account - that the victim fell and struck their head "
                "once on the coffee table - was tested explicitly against the "
                "reconstruction. Predictions were derived from the account first, then "
                "compared with the observed distribution.",
                "All measurements were taken twice by different examiners and the "
                "mean recorded. Discrepancies greater than two degrees in angle were "
                "re-measured.",
                "DNA attribution was completed before the pattern interpretation was "
                "finalised, so that no stain was attributed to a person on pattern "
                "evidence alone.",
            ]),
            ("Tools and Techniques Used", [
                "String-and-protractor origin determination with laser alignment for "
                "three-dimensional convergence.",
                "Digital calipers (0.01 mm resolution) for stain width and length "
                "measurement.",
                "Back-calculation of impact angle using the trigonometric relationship "
                "between the sine of the angle and the ratio of width to length.",
                "Oblique lighting and a photographic stand with fixed perpendicular "
                "geometry for consistent stain imaging.",
                "Capillary electrophoresis DNA typing with a 24-locus autosomal STR "
                "kit; quantitative analysis to assess mixture proportions.",
                "Stereomicroscopy and SEM-EDX of the bat surface to characterise "
                "deposits and to exclude transfer from other sources.",
                "Three-dimensional laser scanning of the lounge to create a metric "
                "model for spatial reconstruction.",
            ]),
            ("Forensic Findings", [
                "Classification identified 47 impact spatter stains (1-4 mm), 23 "
                "cast-off stains, 18 transfer stains and 6 passive drops. The impact "
                "spatter was concentrated on the north wall between 0.9 m and 1.7 m "
                "above the floor, with a secondary cluster on the east wall at 0.4 m "
                "to 0.8 m.",
                "Back-calculation of the north wall cluster produced impact angles "
                "between 41 and 68 degrees, with origins converging on a point 1.12 m "
                "above the floor and 0.63 m from the north wall - a position "
                "consistent with a standing or kneeling victim's head.",
                "Four cast-off arcs were identified on the ceiling and upper north "
                "wall, at heights of 2.14 m, 2.21 m, 2.28 m and 2.44 m. Each arc is "
                "produced when blood is flung from an implement on the retraction "
                "stroke; four distinct arcs indicate a minimum of four blows delivered "
                "above shoulder height.",
                "The east wall cluster at 0.4 m to 0.8 m with near-horizontal "
                "directionality indicates a second, lower position of impact, "
                "consistent with the victim being on or near the floor.",
                "DNA attribution established that all impact spatter and cast-off "
                "stains were the victim's blood. Two transfer stains on the east wall "
                "contained a mixture dominated by the victim's DNA with a minor "
                "component attributable to the suspect.",
                "Item 503 (the bat) showed a pattern of staining to the barrel end "
                "consistent with repeated contact with a blood-bearing surface, and "
                "its diameter corresponds to the six skull defects recorded at "
                "post-mortem.",
                "Item 505 (the suspect's hoodie) showed cast-off deposits to the "
                "right sleeve and shoulder area, in the position expected for an "
                "individual swinging an implement with the right hand.",
                "Item 507, the apparently unrelated kitchen doorframe control, "
                "produced no blood, confirming that no secondary distribution had "
                "occurred through the address.",
            ]),
            ("Evidence Analysis", [
                "The reconstruction is driven by geometry rather than narrative. The "
                "convergence of 47 impact stains on a single point 1.12 m above the "
                "floor is a measurement, not an interpretation, and it is independent "
                "of any account given by any party.",
                "The suspect's account predicts a single impact event with the victim "
                "falling onto a horizontal surface. That prediction is inconsistent "
                "with the observed evidence in three specific respects: there are four "
                "distinct cast-off arcs, impact spatter appears on a vertical wall at "
                "standing head height, and a second lower impact cluster exists that "
                "the account does not explain.",
                "The minimum-blow estimate of four derived from cast-off arcs is "
                "independently corroborated by the six skull defects at post-mortem, "
                "two of which were consistent with blows delivered while the victim "
                "was already low to the ground.",
                "The right-sleeve cast-off on the suspect's hoodie is consistent with "
                "right-handed swinging and inconsistent with a person who merely "
                "assisted after the event, since no other participant's DNA was "
                "detected anywhere in the scene.",
                "The mixture on the east wall transfer stains is the only stain "
                "containing the suspect's DNA, and its location is consistent with "
                "contact between the suspect and a blood-bearing surface during the "
                "assault rather than with post-offence cleanup, which the absence of "
                "any wipe pattern elsewhere excludes.",
                "Every measurement was duplicated independently, and all working "
                "copies of photographic and DNA data were verified by SHA-256 and "
                "SHA-512 against their recorded values before analysis.",
            ]),
            ("Conclusion", [
                "The bloodstain pattern reconstruction establishes that the victim was "
                "upright for at least the first four blows and subsequently low to the "
                "ground for at least two further impacts, and that a cylindrical "
                "implement was swung above shoulder height on multiple occasions.",
                "The minimum number of blows derived from cast-off arcs (four) is "
                "corroborated by the post-mortem finding of six skull defects, and the "
                "stain distribution excludes a single-impact accidental fall.",
                "DNA attribution ties all bloodstaining to the victim except two "
                "east-wall transfer stains carrying a minor component from the "
                "suspect, and cast-off deposits were recovered from the suspect's "
                "right sleeve.",
                "The suspect's account is not supported by the physical evidence. "
                "No exculpatory forensic result was identified, and the reconstruction "
                "is internally consistent across pattern, DNA, wound-morphology and "
                "scene-spatial data.",
            ]),
        ],
    },
    {
        "id": "FC-2026-007",
        "title": "Forged Land-Title Deeds in a Property Fraud Ring",
        "category": "Document Forgery",
        "status": "Closed - Three charges filed; documents declared forgeries",
        "sections": [
            ("Case Background", [
                "A notary public reported that a deed presented for registration "
                "appeared inconsistent with the office's own record of the same "
                "instrument. Subsequent enquiries identified six further deeds "
                "presented across four registration offices over a seven-month period, "
                "all transferring residential properties held by elderly or absent "
                "owners.",
                "Total value of the properties concerned was approximately 2.9 million "
                "units. The investigation was referred to the forensic document "
                "examination laboratory on 5 June 2026.",
            ]),
            ("Incident Description", [
                "Each deed followed the same structure: a grantor who was the "
                "registered owner, a grantee who was a newly formed limited "
                "liability company, and a consideration figure close to but below the "
                "local market rate. Each carried a notarial attestation block and a "
                "signature attributed to the registered owner.",
                "Three of the six deeds had been registered before the inconsistency "
                "was noticed. Three were intercepted at the point of presentation.",
                "The properties were then refinanced or sold onward within weeks of "
                "registration, and the proceeds were transferred to accounts in three "
                "jurisdictions.",
            ]),
            ("Crime Scene Details", [
                "There was no physical crime scene. The 'scene' comprised the seven "
                "questioned deeds, the notary's own protocol book, the registration "
                "office's native electronic records, and the scanner and printer "
                "artifacts recoverable from the office that produced the documents.",
                "All originals were secured under continuity. Where an original had "
                "already been scanned by a registration office, both the original and "
                "the office's scan were obtained so that the scan could be compared "
                "against the physical item.",
                "Handling was restricted to examiners wearing nitrile gloves, and no "
                "questioned document was written on, folded, stapled or subjected to "
                "any destructive test without recorded authority.",
            ]),
            ("Evidence Collected", [
                "Item 601 - Seven questioned deeds (originals) with accompanying "
                "schedules.",
                "Item 602 - The notary's protocol book containing the genuine entry "
                "for the deed that alerted the notary.",
                "Item 603 - Genuine exemplar deeds from the same office covering "
                "2019 to 2026, retained as a comparison corpus.",
                "Item 604 - The notarial attestation stamps and seals taken from "
                "service for comparison against impressions on Items 601.",
                "Item 605 - Ink samples collected from six pens recovered from the "
                "suspects' premises.",
                "Item 606 - Paper samples cut from the questioned deeds and from "
                "reference stock, taken from a non-image area of each document.",
                "Item 607 - Native electronic files of three deeds recovered from a "
                "seized laptop, including autosave and thumbnail artifacts.",
                "Item 608 - Printer and scanner service logs and page counters for "
                "the devices at the suspects' premises.",
                "Item 609 - Envelope and postal items in which two deeds were "
                "delivered to the registration office, bearing postmarks and barcodes.",
            ]),
            ("Forensic Examination Required", [
                "1. Questioned-document examination of the grantor signatures against "
                "known genuine exemplars collected under controlled conditions.",
                "2. Examinations of the notarial attestation blocks against the "
                "genuine protocol entry and the genuine stamp impressions.",
                "3. Ink analysis to determine whether the questioned signatures and "
                "the printed body text were produced by the same and by comparable "
                "writing instruments.",
                "4. Paper examination to establish fibre composition, watermark, "
                "fluorescence and age indicators.",
                "5. Printer and scanner artifact analysis including dot-matrix "
                "microstructure, drop placement and edge bleed.",
                "6. Examination of native electronic files for authorship, creation "
                "history and template reuse.",
                "7. Chronological analysis of postal and registration records to "
                "establish the order of production and presentation.",
            ]),
            ("Investigation Procedure", [
                "The examination proceeded from non-destructive to minimally "
                "invasive. Visual and instrumental comparison was completed first; "
                "microsampling of ink and paper was authorised only after the "
                "non-destructive work was documented.",
                "Comparison was made against a controlled exemplar corpus (Item 603) "
                "rather than against a single specimen, so that natural variation "
                "within the genuine writer's hand could be established.",
                "Signature comparison used the chronological sequence method: the "
                "examiner first familiarised with genuine specimens ordered in time, "
                "then examined the questioned signature without knowing the "
                "examiner's own earlier impressions, and only then compared.",
                "Each questioned document was examined by two examiners "
                "independently, and evaluation was recorded before either examiner's "
                "conclusion was disclosed to the other.",
                "Every original was photographed under oblique, raking and "
                "transmitted light before any handling, and hash values were recorded "
                "for all electronic exhibits.",
            ]),
            ("Tools and Techniques Used", [
                "Video spectral comparator (VSC 6000) with infrared, ultraviolet and "
                "visible light for ink differentiation and obliteration detection.",
                "Comparison microscopy with a stereo microscope and a measuring "
                "microscope for stroke and microstructure comparison.",
                "FTIR and Raman spectroscopy for ink and paper identification; "
                "microspectrophotometry for colour measurement of ink strokes.",
                "Scanning electron microscopy with energy-dispersive X-ray "
                "spectroscopy for paper fibre characterisation and toner "
                "microstructure.",
                "Document authenticity workstation with side-by-side digital overlay "
                "and questioned-signature transparency matching.",
                "Digital forensics of Item 607 using Autopsy with artifact parsing "
                "for document authorship and timeline recovery.",
                "UV fluorescence and oblique illumination for watermark and "
                "surface-feature examination.",
            ]),
            ("Forensic Findings", [
                "Signature examination identified all seven grantor signatures as "
                "forgeries. In each case the questioned signature exhibited "
                "slow-writing characteristics, pen-lift artefacts and construction "
                "indicators absent from the genuine exemplar corpus. The exemplar "
                "corpus contained 96 genuine signatures spanning seven years, and the "
                "questioned specimens fell outside the natural variation of that "
                "corpus in stroke order, proportion and baseline behaviour.",
                "The notarial attestation blocks on Items 601 were compared against "
                "the genuine protocol entry of Item 602. The genuine entry records a "
                "different grantee, a different consideration and a different date. "
                "The stamp impression on the questioned deeds differs from the "
                "genuine stamp of Item 604 in the wear pattern of the border ring - "
                "a difference visible at 20x magnification and consistent across all "
                "seven documents.",
                "Ink analysis by VSC and FTIR distinguished two writing instruments: "
                "the printed body text of all seven deeds is consistent with a single "
                "laser-printer toner, while the signatures are consistent with a "
                "ballpoint ink that matches two of the six pens in Item 605 and "
                "matches none of the reference inks in the notary's office.",
                "Paper examination found all seven deeds printed on stock with a "
                "fluorescence profile inconsistent with the genuine protocol stock of "
                "Item 603, and no watermark was present on any questioned sheet where "
                "the genuine corpus consistently shows one.",
                "Printer artifact analysis identified a repeating drop-placement "
                "defect across all seven documents consistent with a single device, "
                "and the page counters in Item 608 place that device in service at "
                "the suspects' premises during the production window.",
                "Native file examination of Item 607 recovered three documents "
                "sharing a common template with a deleted placeholder field, "
                "autosave entries preceding each presentation date by four to eleven "
                "days, and an authorship string linking all three to the same user "
                "account.",
                "Postal analysis of Item 609 places two of the presentations from a "
                "single post office branch within the same forty-eight hour period.",
            ]),
            ("Evidence Analysis", [
                "The case does not depend on any single examination. Signature, "
                "stamp, ink, paper, printer and electronic-file evidence each "
                "independently indicates forgery, and their agreement in sequence and "
                "timing produces a coherent production history.",
                "The wear-pattern difference in the notarial stamp is the strongest "
                "individualising feature: a counterfeit stamp cannot reproduce the "
                "progressive border-ring wear of the genuine tool, and the difference "
                "appears consistently on all seven documents.",
                "The presence of a common printer defect across all seven deeds, "
                "coupled with the page counters placing that device at the suspects' "
                "premises during the production window, links the documents to a "
                "single production source rather than to independent forgeries.",
                "The chronological sequence method was used to prevent the examiner's "
                "own earlier impressions of the questioned signature from influencing "
                "the evaluation, and independent double examination produced "
                "concurrent agreement on all seven documents.",
                "No genuine signature was found among the seven. No exculpatory "
                "result was identified. Hash verification confirmed that no electronic "
                "exhibit was altered during examination.",
            ]),
            ("Conclusion", [
                "All seven deeds are forgeries. The grantor signatures are "
                "constructed reproductions falling outside the genuine writer's "
                "natural variation, the notarial attestation blocks conflict with the "
                "genuine protocol record, and the stamp impressions differ from the "
                "genuine stamp in progressive wear features.",
                "Ink, paper, printer-artifact and native-file evidence converge on a "
                "single production source at the suspects' premises, with a common "
                "template and a consistent production window preceding each "
                "presentation by four to eleven days.",
                "Three properties were registered before the forgeries were detected "
                "and require corrective action; three were intercepted. The forensic "
                "evidence is complete, independently verified by two examiners and "
                "internally consistent across all seven documents.",
            ]),
        ],
    },
    {
        "id": "FC-2026-008",
        "title": "Clandestine Synthesis Laboratory in an Abandoned Farmhouse",
        "category": "Drug and Chemical Analysis",
        "status": "Closed - Laboratory dismantled; analytical report issued",
        "sections": [
            ("Case Background", [
                "Following a report of chemical odour and unusual waste disposal, "
                "police attended an abandoned farmhouse on 18 July 2026. The property "
                "was found to contain an active synthesis laboratory in the former "
                "granary, with reaction vessels, a hotplate stirrer, a rotary "
                "evaporator and stored chemical stock.",
                "Two occupants were present. The site was declared a chemical hazard "
                "and handed to a specialist entry team with forensic chemist support "
                "before any evidence was recovered.",
            ]),
            ("Incident Description", [
                "The laboratory was in an intermediate stage of operation: one "
                "reaction appeared complete, a second was in progress at the point of "
                "seizure, and a quantity of crude product had been partially purified "
                "by recrystallisation.",
                "Waste solvent had been accumulated in twenty-two unlabelled "
                "containers and three drums, some of which had been buried in an "
                "adjoining field. Fire risk was assessed as severe due to the "
                "quantity of flammable solvent present.",
                "No synthesis was permitted to continue. The in-progress reaction "
                "was made safe by the specialist team before any sampling, and the "
                "quenching procedure was documented contemporaneously.",
            ]),
            ("Crime Scene Details", [
                "The site was divided into five zones: Zone 1, the granary "
                "laboratory; Zone 2, the chemical store; Zone 3, the waste disposal "
                "area including the buried drums; Zone 4, the living quarters; and "
                "Zone 5, the perimeter and access track.",
                "Atmospheric monitoring recorded a lower explosive limit of 18 per "
                "cent in Zone 1. All personnel used intrinsic breathing apparatus and "
                "anti-static clothing. No ignition source was introduced.",
                "Each zone was photographed and mapped before sampling. A grid was "
                "established across Zone 3 to record the position of each buried "
                "container before excavation.",
                "Contamination control was maintained by changing gloves between "
                "zones and by using dedicated tools for each zone, logged on a "
                "contamination register.",
            ]),
            ("Evidence Collected", [
                "Item 701 - Twelve reaction and storage vessels with contents, "
                "individually sealed and labelled with zone and grid reference.",
                "Item 702 - Twenty-two unlabelled solvent containers and three waste "
                "drums from Zones 1 and 3.",
                "Item 703 - Three samples of crude product at different stages of "
                "purification.",
                "Item 704 - Two samples of precursor chemical stock with original "
                "supplier labelling intact.",
                "Item 705 - Filter paper, recrystallisation residues and a set of "
                "laboratory notebooks recovered from Zone 4.",
                "Item 706 - The hotplate stirrer, rotary evaporator and heating "
                "mantle, seized with controllers and memory cards.",
                "Item 707 - Soil samples from the Zone 3 excavation at three depths, "
                "plus an uncontaminated control sample 40 m upwind.",
                "Item 708 - Two mobile handsets and a laptop computer recovered "
                "from Zone 4.",
                "Item 709 - Protective equipment, filters and a respirator cartridge "
                "from the entry point, retained for trace transfer comparison.",
            ]),
            ("Forensic Examination Required", [
                "1. Qualitative and quantitative analysis of all product and "
                "reaction-vessel contents to identify the target substance and any "
                "by-products.",
                "2. Identification of precursor and reagent chemicals, including "
                "assessment against controlled-precursor schedules.",
                "3. Assessment of synthetic route from intermediate residues and "
                "by-product profiles.",
                "4. Purity determination of the finished product.",
                "5. Waste characterization for environmental and safety purposes.",
                "6. Residue analysis of Item 709 to establish which personnel handled "
                "which materials.",
                "7. Soil contamination profiling of Item 707 against the upwind "
                "control.",
                "8. Examination of Item 706 controllers and memory cards for "
                "operational parameters and timing.",
                "9. Digital examination of Item 708 for procurement, "
                "communications and recipe material.",
            ]),
            ("Investigation Procedure", [
                "Safety preceded evidence. The site was rendered safe, atmospheric "
                "conditions were continuously monitored, and no sampling occurred "
                "until the entry team confirmed the zone was within safe limits.",
                "Sampling followed a documented scheme: every container was assigned "
                "a unique identifier before opening, headspace was sampled first, "
                "then a representative bulk sample was taken using dedicated "
                "equipment, and the container was resealed.",
                "Each sample was split into a primary sample and a retained "
                "reserve, both sealed, so that any contested result could be "
                "re-examined without returning to the scene.",
                "Chain of custody was recorded for all 79 exhibits. Temperature and "
                "humidity during transport were logged because several samples were "
                "thermally labile.",
                "Analysis was performed on working portions only. The reserve "
                "portions were sealed and stored under controlled conditions, and "
                "hash values were recorded for all digital exhibits before and after "
                "examination.",
            ]),
            ("Tools and Techniques Used", [
                "Gas chromatography-mass spectrometry (GC-MS) for identification of "
                "volatile and semi-volatile constituents.",
                "Liquid chromatography-tandem mass spectrometry (LC-MS/MS) for "
                "non-volatile and thermally labile species.",
                "Fourier-transform infrared spectroscopy (FTIR) for functional-group "
                "identification of bulk materials.",
                "Nuclear magnetic resonance spectroscopy (1H and 13C NMR) for "
                "structural confirmation of isolated product.",
                "High-performance liquid chromatography with diode-array detection "
                "for purity quantification.",
                "Ion chromatography and inductively coupled plasma mass spectrometry "
                "for precursor and metal-catalyst identification.",
                "Headspace solid-phase microextraction for vapour-phase "
                "characterisation of sealed vessels.",
                "Digital forensics of handsets and computer with write-blocking and "
                "hash verification.",
            ]),
            ("Forensic Findings", [
                "GC-MS and LC-MS/MS identified the target substance in Items 701 and "
                "703 with a purity of 78.4 per cent in the recrystallised sample, "
                "41.2 per cent in the crude sample and 12.7 per cent in the "
                "in-progress reaction mixture.",
                "NMR confirmed the structure of the isolated product with no "
                "ambiguity, and the by-product profile was consistent with the "
                "identified route.",
                "Precursor analysis of Item 704 identified two controlled List I "
                "precursors with intact supplier labelling, one of which was "
                "purchased under a falsified institutional letterhead recovered in "
                "Item 705.",
                "The by-product profile indicates an alternative synthetic route "
                "not commonly encountered in this jurisdiction, distinguished by a "
                "characteristic intermediate that was identified in the reaction "
                "vessel residue.",
                "Waste characterisation of Item 702 identified flammable solvent "
                "mixtures in twenty-two containers and a halogenated waste stream in "
                "one drum, requiring separate disposal. The buried drums had leaked, "
                "and Item 707 soil showed contamination at 30 cm depth absent from "
                "the upwind control.",
                "Residue analysis of Item 709 recovered the target substance on the "
                "respirator cartridge and on the inside of one glove, and a "
                "precursor on the outside of both gloves, consistent with handling "
                "sequence.",
                "Item 706 controller memory recovered setpoints and a run log "
                "covering nineteen days, with a gap coinciding with the date of a "
                "supplier delivery identified in Item 708.",
                "Item 708 yielded procurement messages, a recipe document and "
                "shipping records matching the supplier labelling of Item 704.",
            ]),
            ("Evidence Analysis", [
                "The analytical evidence establishes an operating laboratory rather "
                "than storage: three reaction stages at different completion states, "
                "a run log from the heating equipment, recrystallisation residues and "
                "waste accumulation consistent with sustained activity.",
                "Purity gradient across the three product samples (12.7, 41.2 and "
                "78.4 per cent) maps directly onto the stages of an operating process "
                "and cannot be explained by simple possession of finished product.",
                "The alternative route identified from the by-product profile is "
                "significant: it indicates a degree of synthetic expertise beyond "
                "simple cook-up and is consistent with the recovered recipe "
                "document.",
                "Residue distribution on the protective equipment - precursor "
                "externally, product internally - is consistent with the expected "
                "handling sequence and corroborates direct participation rather than "
                "incidental presence.",
                "Soil contamination at depth beneath the buried drums, absent from "
                "the upwind control, establishes a disposal pathway and an "
                "environmental consequence independent of the drug evidence.",
                "Digital exhibits were hash-verified before and after examination "
                "and all working copies matched their recorded SHA-256 values.",
            ]),
            ("Conclusion", [
                "The site was an active clandestine synthesis laboratory producing a "
                "controlled substance at 78.4 per cent purity, using two controlled "
                "List I precursors obtained under a falsified institutional "
                "letterhead, and operating over a period of at least nineteen days.",
                "The alternative synthetic route identified from the by-product "
                "profile, the presence of a recipe document and the operational run "
                "log together establish deliberate and skilled manufacture rather "
                "than possession.",
                "Waste disposal has caused subsurface contamination requiring "
                "remediation. All 79 exhibits were handled under a documented "
                "continuity record, reserve samples are retained for defence "
                "examination, and all digital working copies were verified by "
                "SHA-256 and SHA-512.",
                "The analytical report is complete and the case is forensically "
                "closed.",
            ]),
        ],
    },
    {
        "id": "FC-2026-009",
        "title": "Sexual Assault Forensic Medical Kit Examination",
        "category": "Sexual Assault Evidence Examination",
        "status": "Closed - Evidence examined and reported; charging decision referred to prosecutor",
        "sections": [
            ("Case Background", [
                "A Sexual Assault Nurse Examiner (SANE) collection was completed at a "
                "regional medical centre at 04:20 hrs on 11 August 2026, "
                "approximately four hours after the reported incident. The kit was "
                "sealed, labelled and transferred to the forensic biology laboratory "
                "the same morning.",
                "The reporting party is referred to throughout as the complainant. "
                "No identifying information is recorded in this document. The "
                "complainant reported loss of consciousness for an indeterminate "
                "period and no memory of the event itself.",
                "The examination was conducted with the complainant's informed "
                "consent, with a support person present, and in accordance with the "
                "national SANE collection protocol.",
            ]),
            ("Incident Description", [
                "The complainant reported waking in an unfamiliar location with "
                "clothing displaced and diffuse soreness. No weapon was reported. "
                "The complainant declined photography of injuries but consented to "
                "swab collection and to retention of the clothing.",
                "The reporting party had consumed alcohol earlier in the evening but "
                "reported no voluntary ingestion of any substance after arriving at "
                "the location. Toxicology was therefore requested to address the "
                "question of substance-facilitated assault.",
                "The case required a biological examination to determine whether "
                "body fluids were present, whose they were, whether any DNA was "
                "suitable for profiling, and whether the findings were consistent "
                "with the account given.",
            ]),
            ("Crime Scene Details", [
                "There was no physical scene available for examination. The mattress "
                "and bedding described by the complainant were not retained by the "
                "complainant and could not be recovered; this limitation is recorded "
                "and its effect on the examination is stated in the findings.",
                "The forensic 'scene' for this examination is the sealed SANE kit "
                "(Item 801), the complainant's retained clothing (Item 802) and the "
                "toxicology specimens collected during the medical examination.",
                "The kit was received with its seal intact, the seal number matching "
                "the collection record. Receipt photographs were taken and the "
                "chain-of-custody form was completed before the seal was broken.",
                "Examination took place in a dedicated biology laboratory under "
                "contamination control: dedicated positive-pressure workspace, "
                "laboratory coat, mask, hair covering and fresh gloves changed "
                "between every item.",
            ]),
            ("Evidence Collected", [
                "Item 801 - The sealed SANE kit comprising oral, anal and vaginal "
                "swabs (dual swabs), a fingernail scraping kit, a hair comb, a "
                "blood reference tube and the collection record.",
                "Item 802 - The complainant's clothing (dress, undergarments and "
                "hosiery), collected wet and packaged separately in paper.",
                "Item 803 - A second set of oral, anal and vaginal swabs taken at "
                "the laboratory under a documented change of protocol, to test the "
                "effect of the original collection timing.",
                "Item 804 - Venous blood and urine specimens for toxicology, "
                "collected at the medical centre with a documented collection time.",
                "Item 805 - The SANE's contemporaneous written record and the "
                "kit's chain-of-custody form.",
                "Item 806 - Reference blood samples from two persons of interest, "
                "obtained under warrant.",
                "Item 807 - Reference samples from the complainant obtained at the "
                "medical centre for exclusion purposes.",
            ]),
            ("Forensic Examination Required", [
                "1. Screening of all swabs and clothing for body fluids using "
                "appropriate sequential tests.",
                "2. DNA profiling of any body fluid identified, with mixture "
                "interpretation where more than one contributor is present.",
                "3. Y-chromosome STR analysis where a male component is present in a "
                "complex mixture.",
                "4. Comparison of any profile against Item 806 and Item 807 "
                "reference samples.",
                "5. Toxicological analysis of Item 804 for alcohol, "
                "sedative-hypnotics and common substance-facilitated assault agents.",
                "6. Assessment of the effect of the four-hour collection delay on "
                "body-fluid recovery.",
                "7. Examination of Item 802 for transfer deposits and for patterns "
                "consistent with the reported displacement of clothing.",
            ]),
            ("Investigation Procedure", [
                "The examination was conducted under contamination control with "
                "documented glove changes between items, and a negative control was "
                "processed alongside every batch so that any laboratory "
                "contamination would be detected.",
                "Screening preceded DNA extraction. A swab was only subjected to "
                "destructive testing after a body-fluid screen was positive and the "
                "decision was recorded, preserving maximum material for "
                "re-examination.",
                "Where a mixture was obtained, the laboratory applied a documented "
                "mixture-interpretation model with a stated threshold for reporting, "
                "and the reasoning was recorded rather than only the conclusion.",
                "Reference comparison was performed blind: the examiner comparing "
                "the questioned profile against a reference was not told whether the "
                "reference was expected to match.",
                "Toxicology was performed on a separate aliquot so that the biology "
                "and toxicology streams could not contaminate one another, and each "
                "stream produced an independent report.",
                "The four-hour collection delay was declared at the outset and is "
                "addressed explicitly in the findings rather than left implicit.",
            ]),
            ("Tools and Techniques Used", [
                "Sequential body-fluid screening: acid phosphatase for semen, "
                "benzidine-free haem detection for blood, and amylase detection for "
                "saliva, each with appropriate controls.",
                "Cobalt light and alternate light source examination for "
                "visualization before destructive testing.",
                "Capillary electrophoresis DNA typing with a 24-locus autosomal STR "
                "kit, plus Y-STR multiplex for male-specific analysis.",
                "Quantitative PCR to assess total DNA and to inform dilution "
                "strategy for mixtures.",
                "Ultrafiltration and differential extraction for the separation of "
                "male and female components in mixed biological material.",
                "Gas chromatography with flame-ionisation detection and "
                "gas chromatography-mass spectrometry for alcohol and "
                "sedative-hypnotic analysis.",
                "Immunoassay screening followed by confirmatory mass spectrometry "
                "for targeted agents.",
            ]),
            ("Forensic Findings", [
                "Screening was positive for semen on the vaginal swab of Item 801 "
                "and on the corresponding area of Item 802, and positive for blood "
                "on the dress of Item 802 in a location consistent with the reported "
                "displacement of clothing. Oral and anal swabs were negative.",
                "DNA profiling of the positive vaginal swab produced a mixture of two "
                "contributors: a major component and a minor component. The major "
                "component matched the complainant's reference (Item 807).",
                "Y-STR analysis of the same swab produced a single male profile that "
                "matched the reference from one person of interest (Item 806, "
                "reference A) and did not match the second (reference B).",
                "Autosomal STR comparison of the male component against reference A "
                "produced a match at all 24 loci with a random-match probability "
                "assessed at less than one in 4.1 billion in the relevant population "
                "database.",
                "Toxicology of Item 804 recorded a blood alcohol concentration of "
                "0.041 g/100 mL. No sedative-hypnotic, no benzodiazepine and no "
                "common substance-facilitated assault agent was detected at or above "
                "the validated limit of detection.",
                "Item 803, the laboratory-taken swabs taken approximately six hours "
                "after the original collection, produced no additional male DNA, "
                "consistent with the expected decline in recoverable material over "
                "that interval.",
                "No DNA was recovered from the fingernail scrapings of Item 801. "
                "This is a negative result and is reported as such without "
                "interpretation beyond the stated limitation.",
                "All negative controls in every batch produced no profile, "
                "confirming the absence of laboratory contamination.",
            ]),
            ("Evidence Analysis", [
                "The principal finding is a two-person mixture in which the male "
                "component is attributable to a single reference individual at all 24 "
                "autosomal loci with concordant Y-STR results. This is a strong, "
                "independently corroborated biological association.",
                "The negative toxicology result is reported plainly. It does not "
                "support substance-facilitated assault on the available specimens, "
                "and the validated detection limits and the four-hour interval "
                "between the reported incident and specimen collection are stated so "
                "that the negative result is not over-read.",
                "The absence of oral and anal swab findings is reported without "
                "inference. A negative screening result does not exclude contact; it "
                "records only what was recoverable from those substrates at the time "
                "of collection.",
                "The four-hour collection delay is the principal limitation of this "
                "examination. It is expected to reduce recoverable male DNA, and the "
                "comparison between Item 801 and Item 803 quantifies that effect "
                "rather than leaving it as a general caveat.",
                "The missing mattress and bedding is a second recorded limitation. "
                "Had those items been retained, an independent source for the male "
                "component might have been available.",
                "Interpretation has been separated from observation throughout: the "
                "profile comparison, the toxicology result and the negative findings "
                "are each stated as observations, with any interpretation clearly "
                "labelled and bounded by the stated limitations.",
                "Negative controls were clean in all batches and every working copy "
                "of electronic data was verified by SHA-256 and SHA-512 against its "
                "recorded value.",
            ]),
            ("Conclusion", [
                "A biological association exists between the complainant's vaginal "
                "swab and reference individual A: a two-person mixture containing a "
                "male component matching that reference at all 24 autosomal STR loci "
                "with a concordant Y-STR profile and a random-match probability of "
                "less than one in 4.1 billion.",
                "Toxicology detected alcohol at 0.041 g/100 mL and did not detect "
                "any sedative-hypnotic or common substance-facilitated assault agent "
                "at or above the validated limits of detection.",
                "Two limitations are recorded and materially affect the scope of the "
                "report: a four-hour delay between the reported incident and kit "
                "collection, and the unavailability of the mattress and bedding. "
                "Neither limitation affects the strength of the positive association "
                "reported above.",
                "The examination was conducted under documented contamination "
                "control with clean negative controls, all transfers were recorded "
                "in the chain of custody, and reserve material is retained for "
                "defence examination. The charging decision is a matter for the "
                "prosecutor and is not a forensic conclusion.",
            ]),
        ],
    },
    {
        "id": "FC-2026-010",
        "title": "Fatal Two-Vehicle Collision at a Rural Intersection",
        "category": "Road Accident and Forensic Reconstruction",
        "status": "Closed - Reconstruction report issued; findings support the traffic citation",
        "sections": [
            ("Case Background", [
                "At 17:42 hrs on 2 October 2026, a collision occurred at an "
                "unsignalised rural intersection between a heavy goods vehicle "
                "travelling north and a passenger car travelling east. The driver of "
                "the passenger car, aged 64, died at the scene. The heavy goods "
                "vehicle driver sustained minor injuries.",
                "The intersection has a stop sign on the east approach and no "
                "control on the north approach. Sight lines on the east approach "
                "were partially obstructed by a hedgerow and by a parked agricultural "
                "trailer on the verge.",
                "A collision reconstruction was requested to establish approach "
                "speeds, pre-impact actions, the point of impact and whether any "
                "vehicle defect contributed.",
            ]),
            ("Incident Description", [
                "Physical evidence indicates the passenger car entered the "
                "intersection without stopping at the stop sign and was struck on the "
                "driver's side front door by the heavy goods vehicle's front "
                "offside. The passenger car rotated approximately 140 degrees and "
                "came to rest 11.4 m from the point of impact.",
                "The heavy goods vehicle braked and left 26.8 m of skid marks before "
                "coming to rest 34.1 m beyond the point of impact. No pre-braking "
                "marks were found, indicating the driver's perception-reaction "
                "interval had elapsed before braking began.",
                "The passenger car's event data recorder was undamaged and fully "
                "recovered. The heavy goods vehicle's recorder had a serviceable "
                "interface but a known firmware limitation on channel availability.",
            ]),
            ("Crime Scene Details", [
                "The scene was mapped before any vehicle was moved. A total station "
                "survey established 184 control points across a 90 m by 70 m area, "
                "including the intersection, both approach roads, the debris field, "
                "all skid marks and both final rest positions.",
                "The road surface was dry at the time of the collision; the scene "
                "was attended within forty minutes and light rain began approximately "
                "ninety minutes after the event, so surface condition was documented "
                "and photographed before any change.",
                "Ambient conditions were recorded: 11 degrees Celsius, daylight, "
                "visibility in excess of 1,000 m, sun elevation 14 degrees in the "
                "south-west which produced glare on the east approach at the time of "
                "the collision.",
                "Both vehicles were photographed in situ with scales, then "
                "transported to a secure compound where they were examined without "
                "being repaired, washed or moved from their transported positions.",
            ]),
            ("Evidence Collected", [
                "Item 901 - The event data recorder download from the passenger car "
                "(binary file with a hash manifest).",
                "Item 902 - The heavy goods vehicle's recorder download with a "
                "documented channel-availability limitation.",
                "Item 903 - Nineteen photographs of skid marks with scales, plus "
                "the total station survey data file.",
                "Item 904 - Debris survey with 63 marked fragments and their "
                "distribution map.",
                "Item 905 - Both vehicles in their post-collision condition, "
                "including tyre and wheel examination sets.",
                "Item 906 - The traffic sign assembly (stop sign and post) recovered "
                "for retroreflectivity and strike examination.",
                "Item 907 - Tyre rubber deposits lifted from the road surface at "
                "the point of impact.",
                "Item 908 - The hedgerow and verge survey, including the parked "
                "agricultural trailer and its obstruction geometry.",
                "Item 909 - Maintenance and inspection records for both vehicles "
                "covering the twelve months preceding the collision.",
            ]),
            ("Forensic Examination Required", [
                "1. Event data recorder extraction and decoding for both vehicles.",
                "2. Skid-mark measurement and friction analysis to derive pre-braking "
                "and impact speeds.",
                "3. Debris-field analysis to establish the point of impact and the "
                "separation sequence.",
                "4. Vehicle damage profile analysis and energy-of-deformation "
                "calculation.",
                "5. Tyre and wheel examination to exclude or confirm a contributing "
                "vehicle defect.",
                "6. Sight-line and stopping-sight-distance analysis for the east "
                "approach.",
                "7. Traffic sign retroreflectivity and strike examination.",
                "8. Reconstruction modelling to test the consistency of the "
                "independent speed estimates.",
            ]),
            ("Investigation Procedure", [
                "The scene was surveyed before any vehicle was recovered, and the "
                "survey was repeated after recovery to confirm that the recorded "
                "geometry matched the scene as left.",
                "Speed was estimated by three independent methods - event data "
                "recorder, skid-mark friction analysis and damage-energy analysis - "
                "and the three results were compared only after each had been "
                "calculated independently. Convergence of independent estimates is "
                "the basis for reporting a speed range.",
                "Both recorders were downloaded using manufacturer tooling with the "
                "download hash recorded at the time. The heavy goods vehicle's "
                "firmware limitation was documented before decoding so that absent "
                "channels would not be mistaken for absent data.",
                "Vehicle examination was non-destructive and performed before any "
                "repair. Tyre tread depth, brake lining condition and steering "
                "geometry were measured and recorded whether or not they were "
                "expected to be relevant.",
                "The sight-line analysis used the surveyed geometry and the actual "
                "vehicle dimensions rather than nominal design values, and was "
                "checked against the driver's stated line of sight.",
                "All data files were hash-verified before and after analysis to "
                "confirm working-copy integrity.",
            ]),
            ("Tools and Techniques Used", [
                "Total station survey with reflectorless measurement for scene "
                "control and debris mapping.",
                "Event data recorder decoding with manufacturer tooling and an "
                "independent verification parser.",
                "Skid-mark measurement with digital calipers and tape, and friction "
                "analysis using a measured skid resistance value for the surface.",
                "Crush-profile measurement with a three-dimensional laser scan and "
                "energy-of-deformation calculation using published stiffness "
                "coefficients.",
                "PC-Crash and a validated multibody simulation for scenario testing "
                "and consistency checking.",
                "Retroreflectometry of the stop sign assembly to a calibrated "
                "standard.",
                "Tyre examination with stereomicroscopy and SEM-EDX of rubber "
                "deposits for surface-to-surface transfer comparison.",
                "Photogrammetric reconstruction from scene photographs for "
                "independent spatial verification.",
            ]),
            ("Forensic Findings", [
                "The passenger car's event data recorder recorded a vehicle speed of "
                "94 km/h in the five seconds before impact with no braking input and "
                "no steering input in the final 1.5 seconds. Throttle position was "
                "steady at 42 per cent.",
                "Skid-mark analysis of the heavy goods vehicle's 26.8 m marks, using "
                "a measured skid resistance for the dry surface, produced an "
                "estimated pre-braking speed of 71 km/h with a perception-reaction "
                "interval consistent with an unobstructed view once the intersection "
                "was reached.",
                "Debris distribution places the point of impact 1.8 m inside the "
                "intersection on the north half of the eastbound lane, with the "
                "highest fragment density at that point and a trailing distribution "
                "consistent with post-impact rotation.",
                "Damage-energy analysis of the passenger car's crush profile "
                "produced an impact speed estimate of 88 to 97 km/h, which brackets "
                "the event data recorder value of 94 km/h.",
                "The three independent estimates - recorder (94 km/h), skid/friction "
                "(91 to 96 km/h) and damage energy (88 to 97 km/h) - converge, and "
                "the reconstruction reports a pre-impact passenger car speed of 94 "
                "km/h with a range of 88 to 97 km/h.",
                "Tyre examination found all four passenger car tyres at 4.1 mm "
                "average tread depth, above the legal minimum, with no sidewall "
                "damage and no evidence of a blowout or deflation before impact. "
                "Brake examination found serviceable linings with no hydraulic "
                "failure. No contributing vehicle defect was identified.",
                "The stop sign's retroreflectivity measured 112 mcd/lx/m2, within "
                "specification, and no strike damage was present on the post. The "
                "sign was correctly positioned and legible from the required "
                "distance when unobstructed.",
                "Sight-line analysis establishes that the hedgerow and the parked "
                "agricultural trailer reduced the available sight triangle on the "
                "east approach to 41 m, against a required stopping sight distance "
                "of 57 km/h at 94 km/h-equivalent closing speed. The east-approach "
                "driver therefore had insufficient sight distance to react even had "
                "the stop sign been obeyed.",
                "Event data recorder channel availability on the heavy goods vehicle "
                "was confirmed as a firmware limitation, not as missing data; the "
                "channels that were available recorded no brake application before "
                "the 26.8 m marks began.",
            ]),
            ("Evidence Analysis", [
                "The convergence of three independently calculated speed estimates "
                "is the central strength of this reconstruction. Each relies on "
                "different physical principles - stored electronic data, "
                "friction-based skid analysis and deformation energy - so their "
                "agreement is not coincidental.",
                "The point of impact derived from the debris field is consistent "
                "with the damage profiles on both vehicles and with the rest "
                "positions, which means the geometric reconstruction is internally "
                "consistent and does not depend on any single measurement.",
                "The absence of a vehicle defect is a genuine negative finding, "
                "recorded after examination rather than assumed. It removes the most "
                "common alternative explanation for a loss of control.",
                "The sight-line obstruction is a contributory factor but not a "
                "causal one: the east-approach driver was required to stop, and the "
                "stop sign was correctly positioned, legible and within "
                "specification. The obstruction reduces the margin available after a "
                "compliant stop, it does not excuse the absence of one.",
                "Sun glare at 14 degrees elevation in the south-west was recorded "
                "as an environmental condition but is not relied upon as a finding, "
                "because the sun was behind the heavy goods vehicle rather than in "
                "the east-approach driver's line of sight at the relevant moment.",
                "The heavy goods vehicle's firmware limitation is disclosed rather "
                "than concealed. The available channels were sufficient for the "
                "speed estimate, and no inference was drawn from an absent channel.",
                "All data files were hash-verified before and after analysis, and "
                "the survey was repeated after vehicle recovery to confirm scene "
                "geometry.",
            ]),
            ("Conclusion", [
                "The passenger car entered the intersection at 94 km/h (range 88 to "
                "97 km/h), derived from three independent and converging methods, "
                "without stopping at a stop-sign-controlled approach and without "
                "braking or steering input in the final 1.5 seconds.",
                "The heavy goods vehicle was travelling at approximately 71 km/h and "
                "braked for 26.8 m before impact. The point of impact was 1.8 m "
                "inside the intersection on the north half of the eastbound lane.",
                "No vehicle defect on either vehicle contributed to the collision. "
                "The stop sign was correctly positioned, legible and within "
                "retroreflectivity specification.",
                "The hedgerow and the parked agricultural trailer reduced the "
                "available sight triangle on the east approach to 41 m, below the "
                "required stopping sight distance, and this is recorded as a "
                "contributory environmental factor.",
                "The reconstruction is internally consistent across event data, "
                "skid analysis, debris geometry and damage energy. All data files "
                "were verified by SHA-256 and SHA-512 before and after analysis, and "
                "the findings support the traffic citation issued.",
            ]),
        ],
    },
]

SECTION_ORDER = [
    "Case ID",
    "Case Title",
    "Case Background",
    "Incident Description",
    "Crime Scene Details",
    "Evidence Collected",
    "Forensic Examination Required",
    "Investigation Procedure",
    "Tools and Techniques Used",
    "Forensic Findings",
    "Evidence Analysis",
    "Conclusion",
    "Case Status",
]


def slug(text: str) -> str:
    keep = [c.lower() if c.isalnum() else "-" for c in text]
    s = "".join(keep)
    while "--" in s:
        s = s.replace("--", "-")
    return s.strip("-")


def build_docx(case: dict) -> Path:
    doc = Document()

    # Base style
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(10.5)
    style.paragraph_format.space_after = Pt(6)

    # Title block
    t = doc.add_paragraph()
    t.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = t.add_run("FORENSIC INVESTIGATION CASE STUDY")
    r.bold = True
    r.font.size = Pt(16)
    r.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)

    sub = doc.add_paragraph()
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = sub.add_run(case["title"])
    r.bold = True
    r.font.size = Pt(12.5)

    meta = doc.add_paragraph()
    meta.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = meta.add_run(f'{case["id"]}  |  {case["category"]}  |  {case["status"]}')
    r.font.size = Pt(9.5)
    r.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

    disc = doc.add_paragraph()
    disc.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = disc.add_run(DISCLAIMER)
    r.italic = True
    r.font.size = Pt(8)
    r.font.color.rgb = RGBColor(0x94, 0xA3, 0xB8)

    doc.add_paragraph("_" * 78)

    # 1. Case ID
    doc.add_heading("Case ID", level=1)
    doc.add_paragraph(case["id"])

    # 2. Case Title
    doc.add_heading("Case Title", level=1)
    doc.add_paragraph(case["title"])

    # 3-12. narrative sections
    for heading, paragraphs in case["sections"]:
        doc.add_heading(heading, level=1)
        for p in paragraphs:
            doc.add_paragraph(p)

    # 13. Case Status
    doc.add_heading("Case Status", level=1)
    doc.add_paragraph(case["status"])

    doc.add_paragraph("_" * 78)
    foot = doc.add_paragraph()
    foot.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = foot.add_run(
        "Fictional test document generated for the EvidenceFusion AI platform. "
        "Not an official forensic record."
    )
    r.italic = True
    r.font.size = Pt(8)
    r.font.color.rgb = RGBColor(0x94, 0xA3, 0xB8)

    # Core properties
    doc.core_properties.title = case["title"]
    doc.core_properties.subject = f'{case["id"]} - {case["category"]}'
    doc.core_properties.category = case["category"]
    doc.core_properties.comments = DISCLAIMER

    fname = f'{case["id"]}_{slug(case["title"])}.docx'
    path = OUT / fname
    doc.save(path)
    return path


def build_index(rows: list) -> None:
    csv_path = OUT / "Master_Index.csv"
    with open(csv_path, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["Case ID", "Case Title", "Filename", "Category", "Case Status"])
        for r in rows:
            w.writerow([r["id"], r["title"], r["file"], r["category"], r["status"]])

    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(10)

    t = doc.add_paragraph()
    t.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = t.add_run("FORENSIC CASE STUDIES - MASTER INDEX")
    r.bold = True
    r.font.size = Pt(15)

    d = doc.add_paragraph()
    d.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = d.add_run(DISCLAIMER)
    r.italic = True
    r.font.size = Pt(8)

    table = doc.add_table(rows=1, cols=5)
    table.style = "Light Grid Accent 1"
    hdr = table.rows[0].cells
    for i, name in enumerate(["Case ID", "Case Title", "Filename", "Category", "Case Status"]):
        hdr[i].text = ""
        p = hdr[i].paragraphs[0]
        run = p.add_run(name)
        run.bold = True
        run.font.size = Pt(9)

    for row in rows:
        cells = table.add_row().cells
        for i, key in enumerate(["id", "title", "file", "category", "status"]):
            cells[i].text = ""
            run = cells[i].paragraphs[0].add_run(str(row[key]))
            run.font.size = Pt(8.5)

    doc.add_paragraph()
    note = doc.add_paragraph()
    r = note.add_run(
        f"Total case studies: {len(rows)}. All documents are fictional and were "
        "created for testing the EvidenceFusion AI upload, extraction and "
        "visualisation workflow."
    )
    r.font.size = Pt(9)

    doc.core_properties.title = "Forensic Case Studies - Master Index"
    doc.save(OUT / "Master_Index.docx")


def main():
    rows = []
    for case in CASES:
        path = build_docx(case)
        rows.append({
            "id": case["id"],
            "title": case["title"],
            "file": path.name,
            "category": case["category"],
            "status": case["status"],
        })
        print(f"  created {path.name}  ({path.stat().st_size} bytes)")

    build_index(rows)
    print(f"  created Master_Index.csv")
    print(f"  created Master_Index.docx")
    print(f"\n{len(rows)} case studies written to {OUT}")


if __name__ == "__main__":
    main()
