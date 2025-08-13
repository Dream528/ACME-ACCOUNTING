import { Body, ConflictException, Controller, Get, Post } from '@nestjs/common';
import { Op } from 'sequelize';
import { Company } from '../../db/models/Company';
import {
  Ticket,
  TicketCategory,
  TicketStatus,
  TicketType,
} from '../../db/models/Ticket';
import { User, UserRole } from '../../db/models/User';

interface newTicketDto {
  type: TicketType;
  companyId: number;
}

interface TicketDto {
  id: number;
  type: TicketType;
  companyId: number;
  assigneeId: number;
  status: TicketStatus;
  category: TicketCategory;
}

@Controller('api/v1/tickets')
export class TicketsController {
  @Get()
  async findAll() {
    return await Ticket.findAll({ include: [Company, User] });
  }

  @Post()
  async create(@Body() newTicketDto: newTicketDto) {
    const { type, companyId } = newTicketDto;

    // Check for duplicate registrationAddressChange tickets
    if (type === TicketType.registrationAddressChange) {
      const existingTicket = await Ticket.findOne({
        where: { companyId, type: TicketType.registrationAddressChange }
      });
      
      if (existingTicket) {
        throw new ConflictException(
          'Company already has a registrationAddressChange ticket'
        );
      }
    }

    const category =
      type === TicketType.managementReport
        ? TicketCategory.accounting
        : type === TicketType.strikeOff
        ? TicketCategory.management
        : TicketCategory.corporate;

    let userRole: UserRole;
    let fallbackRole: UserRole | null = null;

    if (type === TicketType.managementReport) {
      userRole = UserRole.accountant;
    } else if (type === TicketType.strikeOff) {
      userRole = UserRole.director;
    } else {
      userRole = UserRole.corporateSecretary;
      fallbackRole = UserRole.director;
    }

    // Try to find assignees with primary role
    let assignees = await User.findAll({
      where: { companyId, role: userRole },
      order: [['createdAt', 'DESC']],
    });

    // If no assignees found and we have a fallback role, try that
    if (!assignees.length && fallbackRole) {
      assignees = await User.findAll({
        where: { companyId, role: fallbackRole },
        order: [['createdAt', 'DESC']],
      });
      
      if (assignees.length > 1) {
        throw new ConflictException(
          `Multiple users with role ${fallbackRole}. Cannot create a ticket`
        );
      }
    }

    if (!assignees.length) {
      throw new ConflictException(
        `Cannot find user with role ${userRole}${fallbackRole ? ` or ${fallbackRole}` : ''} to create a ticket`
      );
    }

    // Check for multiple users with the same role (for both primary and fallback roles)
    if (assignees.length > 1) {
      throw new ConflictException(
        `Multiple users with role ${userRole}. Cannot create a ticket`
      );
    }

    const assignee = assignees[0];

    const ticket = await Ticket.create({
      companyId,
      assigneeId: assignee.id,
      category,
      type,
      status: TicketStatus.open,
    });

    // Side effect: If this is a strikeOff ticket, resolve all other active tickets in the company
    if (type === TicketType.strikeOff) {
      await Ticket.update(
        { status: TicketStatus.resolved },
        { 
          where: { 
            companyId,
            id: { [Op.ne]: ticket.id },
            status: TicketStatus.open
          }
        }
      );
    }

    const ticketDto: TicketDto = {
      id: ticket.id,
      type: ticket.type,
      assigneeId: ticket.assigneeId,
      status: ticket.status,
      category: ticket.category,
      companyId: ticket.companyId,
    };

    return ticketDto;
  }
}
