"use client";
import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Network,
  Search,
  FileText,
  Plus,
  Paperclip,
  ChevronDown,
  Receipt,
  BarChart2,
  Settings
} from "lucide-react";
import Link from "next/link";

export default function ContractLevelDisplay() {
  const [apiData, setApiData] = useState<any>(null);

  useEffect(() => {
    const fetchBudgetVsActuals = async () => {
      try {
        const response = await fetch('/api/vendor_portal?action=getBudgetVsActuals');
        const json = await response.json();
        if (json.status === "success" && json.data) {
          const payload = typeof json.data === "string" ? JSON.parse(json.data) : json.data;
          setApiData(payload);
        }
      } catch (error) {
        console.error("Error fetching data:", error);
      }
    };
    fetchBudgetVsActuals();
  }, []);

  return (
    <div className="min-h-screen pb-24 bg-background text-foreground font-sans">
      {/* TopAppBar */}
      <header className="fixed top-0 w-full z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 flex justify-between items-center px-4 h-14 border-b">
        <div className="flex items-center gap-3">
          <Network className="h-5 w-5 text-primary" />
          <h1 className="text-lg font-bold text-primary tracking-tight">
            Contract Ledger
          </h1>
        </div>
        <div className="flex items-center">
          <Button variant="ghost" size="icon" className="rounded-full">
            <Search className="h-5 w-5 text-primary" />
          </Button>
        </div>
      </header>

      {/* Main Canvas */}
      <main className="pt-24 px-6 md:ml-16 max-w-2xl mx-auto">
        <div className="mb-8">
          <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground mb-2">
            HIERARCHY VIEW
          </p>
          <h2 className="text-3xl font-bold text-primary tracking-tight">
            Equity Ledger
          </h2>
        </div>



        {/* Tree View Container */}
        <div className="relative space-y-12">
          {apiData ? apiData.slice(0, 3).map((item: any, index: number) => (
            <div key={index} className="relative">
              {/* Root Node: Contract */}
              <div className="relative z-10 mb-8">
                <div className="flex items-center gap-6 group">
                  {/* Node Icon/Anchor */}
                  <div className="flex-none w-12 h-12 rounded-xl bg-primary flex items-center justify-center text-primary-foreground shadow-md ring-4 ring-background">
                    <FileText className="h-6 w-6" />
                  </div>

                  {/* Node Details */}
                  <Card className="flex-grow p-5 hover:bg-accent transition-colors duration-200 cursor-pointer border shadow-md">
                    <div className="flex justify-between items-baseline mb-2">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-primary">
                        CONTRACT
                      </span>
                      <span className="text-[10px] font-medium text-muted-foreground">
                        01-Mar-2026
                      </span>
                    </div>
                    <div className="text-sm font-bold text-foreground">
                      Contract - {item.planningelementid}
                    </div>
                    <div className="text-sm text-muted-foreground mt-1">
                      {item.planningelementname}
                    </div>
                  </Card>
                </div>

                {/* Vertical Connector Line (down to children) */}
                <div className="absolute left-6 top-12 bottom-[-40px] w-[2px] bg-border"></div>
              </div>

              {/* Child Nodes Section */}
              <div className="ml-16 space-y-6">
                {/* Node: PO-01 */}
                <div className="relative flex items-center gap-4 group">
                  {/* Horizontal Elbow Connector */}
                  <div className="absolute -left-10 top-1/2 w-10 h-[2px] bg-border"></div>

                  {/* Expand Icon */}
                  <Button
                    variant="outline"
                    size="icon"
                    className="relative z-10 flex-none w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-primary transition-colors bg-background border-2"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>

                  {/* Node Details */}
                  <Card className="flex-grow p-4 hover:bg-accent transition-colors duration-200 cursor-pointer flex items-center justify-between border shadow-sm">
                    <div>
                      <div className="flex items-center gap-3 mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-secondary-foreground">
                          PO
                        </span>
                        <span className="text-[10px] font-medium text-muted-foreground">
                          01-Mar-2026
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="text-sm font-semibold text-foreground">
                          PO-01
                        </div>
                        <Paperclip className="h-3 w-3 text-muted-foreground" />
                      </div>
                    </div>
                    <ChevronDown className="h-4 w-4 text-muted-foreground/50" />
                  </Card>
                </div>

                {/* Node: PO-02 */}
                <div className="relative flex items-center gap-4 group">
                  {/* Horizontal Elbow Connector */}
                  <div className="absolute -left-10 top-1/2 w-10 h-[2px] bg-border"></div>

                  {/* Expand Icon */}
                  <Button
                    variant="outline"
                    size="icon"
                    className="relative z-10 flex-none w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-primary transition-colors bg-background border-2"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>

                  {/* Node Details */}
                  <Card className="flex-grow p-4 hover:bg-accent transition-colors duration-200 cursor-pointer flex items-center justify-between border shadow-sm">
                    <div>
                      <div className="flex items-center gap-3 mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-secondary-foreground">
                          PO
                        </span>
                        <span className="text-[10px] font-medium text-muted-foreground">
                          01-Mar-2026
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="text-sm font-semibold text-foreground">
                          PO-02
                        </div>
                        <Paperclip className="h-3 w-3 text-muted-foreground" />
                      </div>
                    </div>
                    <ChevronDown className="h-4 w-4 text-muted-foreground/50" />
                  </Card>
                </div>
              </div>
            </div>
          )) : (
            <div className="text-center text-muted-foreground py-8">
              Loading contracts...
            </div>
          )}
        </div>
      </main>

      {/* BottomNavBar */}
      <nav className="fixed bottom-0 left-0 w-full flex justify-around items-center px-4 pb-4 pt-2 bg-background/80 backdrop-blur-md z-50 rounded-t-lg shadow-[0_-4px_24px_rgba(0,0,0,0.04)] border-t border-border">
        <Link
          href="#"
          className="flex flex-col items-center justify-center bg-primary text-primary-foreground rounded-xl py-1.5 px-3"
        >
          <FileText className="h-5 w-5 mb-1" />
          <span className="text-[11px] font-bold uppercase tracking-widest">
            Contracts
          </span>
        </Link>
        <Link
          href="#"
          className="flex flex-col items-center justify-center text-muted-foreground py-1.5 px-3 hover:text-primary transition-colors"
        >
          <Receipt className="h-5 w-5 mb-1" />
          <span className="text-[11px] font-bold uppercase tracking-widest">
            Orders
          </span>
        </Link>
        <Link
          href="#"
          className="flex flex-col items-center justify-center text-muted-foreground py-1.5 px-3 hover:text-primary transition-colors"
        >
          <BarChart2 className="h-5 w-5 mb-1" />
          <span className="text-[11px] font-bold uppercase tracking-widest">
            Analytics
          </span>
        </Link>
        <Link
          href="#"
          className="flex flex-col items-center justify-center text-muted-foreground py-1.5 px-3 hover:text-primary transition-colors"
        >
          <Settings className="h-5 w-5 mb-1" />
          <span className="text-[11px] font-bold uppercase tracking-widest">
            Settings
          </span>
        </Link>
      </nav>
    </div>
  );
}
