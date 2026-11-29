import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { PrismaService } from '../../prisma/prisma.service';

export type NotificationEvent =
  | 'SUBMITTED'
  | 'OFFICE_APPROVED'
  | 'REJECTED'
  | 'INFO_REQUESTED'
  | 'SLA_REMINDER'
  | 'ESCALATION'
  | 'CERTIFICATE_READY';

export type Locale = 'en' | 'om' | 'am';

export interface SmsProvider {
  sendSms(phone: string, message: string): Promise<{ providerId: string }>;
}

/**
 * Default stub SMS provider.
 * To connect Ethio Telecom or a local SMPP/REST gateway, implement SmsProvider
 * using process.env.SMS_GATEWAY_URL and process.env.SMS_GATEWAY_API_KEY and bind via DI.
 */
@Injectable()
export class StubSmsProvider implements SmsProvider {
  private readonly logger = new Logger(StubSmsProvider.name);

  async sendSms(phone: string, message: string): Promise<{ providerId: string }> {
    this.logger.log(`[SMS STUB] To=${phone} Msg="${message.slice(0, 60)}..."`);
    return { providerId: `stub-${Date.now()}` };
  }
}

const TEMPLATES: Record<
  NotificationEvent,
  Record<Locale, { subject: string; body: (ctx: Record<string, string>) => string }>
> = {
  SUBMITTED: {
    en: {
      subject: 'MWU Clearance Request Submitted',
      body: (c) => `Your clearance request ${c.reqNo} has been submitted for office review.`,
    },
    om: {
      subject: 'Gaaffiin Qulqullinaa MWU Ergameera',
      body: (c) => `Gaaffiin qulqullinaa kee ${c.reqNo} gara waajjiraaleetti ergameera.`,
    },
    am: {
      subject: 'የMWU ክሊራንስ ጥያቄ ቀርቧል',
      body: (c) => `የክሊራንስ ጥያቄዎ ${c.reqNo} ለቢሮዎች ግምገማ ተልኳል።`,
    },
  },
  OFFICE_APPROVED: {
    en: {
      subject: 'Office Clearance Approved',
      body: (c) => `${c.office} approved request ${c.reqNo}.`,
    },
    om: {
      subject: 'Waajjirri Qulqullina Mirkaneesse',
      body: (c) => `${c.office} gaaffii ${c.reqNo} mirkaneesseera.`,
    },
    am: {
      subject: 'የቢሮ ክሊራንስ ጸድቋል',
      body: (c) => `${c.office} ጥያቄ ${c.reqNo}ን አጽድቋል።`,
    },
  },
  REJECTED: {
    en: {
      subject: 'Action Required: Clearance Step Rejected',
      body: (c) => `${c.office} rejected request ${c.reqNo}. Reason: ${c.reason}`,
    },
    om: {
      subject: 'Tarkaanfiin Barbaachisa: Gaaffiin Kuffifameera',
      body: (c) => `${c.office} gaaffii ${c.reqNo} kuffiseera. Sababa: ${c.reason}`,
    },
    am: {
      subject: 'እርምጃ ያስፈልጋል፡ የክሊራንስ ደረጃ ውድቅ ተደርጓል',
      body: (c) => `${c.office} ጥያቄ ${c.reqNo}ን ውድቅ አድርጓል። ምክንያት፡ ${c.reason}`,
    },
  },
  INFO_REQUESTED: {
    en: {
      subject: 'Additional Information Requested',
      body: (c) => `${c.office} requested information on ${c.reqNo}: ${c.reason}`,
    },
    om: {
      subject: 'Odeeffannoon Dabalataa Gaafatame',
      body: (c) => `${c.office} gaaffii ${c.reqNo} irratti odeeffannoo gaafate: ${c.reason}`,
    },
    am: {
      subject: 'ተጨማሪ መረጃ ተጠይቋል',
      body: (c) => `${c.office} በ${c.reqNo} ላይ መረጃ ጠይቋል፡ ${c.reason}`,
    },
  },
  SLA_REMINDER: {
    en: {
      subject: 'SLA Reminder: Pending Clearance Step',
      body: (c) => `Request ${c.reqNo} at ${c.office} is approaching its SLA deadline.`,
    },
    om: {
      subject: 'Yaadachiisa Yeroo SLA',
      body: (c) => `Gaaffiin ${c.reqNo} waajjira ${c.office} keessatti yeroon isaa dhiyaateera.`,
    },
    am: {
      subject: 'የጊዜ ገደብ ማሳሰቢያ',
      body: (c) => `ጥያቄ ${c.reqNo} በ${c.office} የጊዜ ገደቡ ሊያልቅ ተቃርቧል።`,
    },
  },
  ESCALATION: {
    en: {
      subject: 'Escalation Alert: Overdue Clearance Step',
      body: (c) => `Request ${c.reqNo} at ${c.office} exceeded SLA and has been escalated.`,
    },
    om: {
      subject: 'Akeekkachiisa Yeroo Darbee',
      body: (c) => `Gaaffiin ${c.reqNo} waajjira ${c.office} keessatti yeroo isaa darbeera.`,
    },
    am: {
      subject: 'የዘገየ ጥያቄ ማሳሰቢያ',
      body: (c) => `ጥያቄ ${c.reqNo} በ${c.office} የጊዜ ገደቡን አልፏል።`,
    },
  },
  CERTIFICATE_READY: {
    en: {
      subject: 'Your MWU Clearance Certificate Is Ready',
      body: (c) => `All offices cleared ${c.reqNo}. Download your PDF certificate (${c.serial}).`,
    },
    om: {
      subject: 'Waraqaan Ragaa Qulqullinaa Qophaa’eera',
      body: (c) => `Waajjiraaleen hundi ${c.reqNo} mirkaneessaniiru. PDF (${c.serial}) buufadhu.`,
    },
    am: {
      subject: 'የMWU ክሊራንስ ሰርተፍኬትዎ ዝግጁ ነው',
      body: (c) => `ሁሉም ቢሮዎች ${c.reqNo}ን አጽድቀዋል። PDF ሰርተፍኬትዎን (${c.serial}) ያውርዱ።`,
    },
  },
};

@Injectable()
export class NotificationsService {
  private readonly transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'localhost',
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });

  constructor(
    private readonly prisma: PrismaService,
    private readonly smsProvider: StubSmsProvider
  ) {}

  async dispatch(params: {
    userId: string;
    clearanceRequestId?: string;
    event: NotificationEvent;
    locale: Locale;
    context: Record<string, string>;
    sendEmail?: boolean;
    sendSms?: boolean;
  }) {
    const tpl = TEMPLATES[params.event][params.locale] ?? TEMPLATES[params.event].en;
    const message = tpl.body(params.context);

    await this.prisma.notification.create({
      data: {
        userId: params.userId,
        clearanceRequestId: params.clearanceRequestId,
        channel: 'IN_APP',
        title: tpl.subject,
        message,
        status: 'DELIVERED',
        sentAt: new Date(),
      },
    });

    const user = await this.prisma.user.findUnique({ where: { id: params.userId } });
    if (!user) return;

    if (params.sendEmail && user.email) {
      await this.transporter
        .sendMail({
          from: process.env.SMTP_FROM || 'MWU Clearance <clearance@mwu.edu.et>',
          to: user.email,
          subject: tpl.subject,
          text: message,
        })
        .catch(() => undefined);
    }

    if (params.sendSms && user.phone) {
      await this.smsProvider.sendSms(user.phone, message);
    }
  }
}
